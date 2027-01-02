import { randomUUID } from "node:crypto";
import { Chess, type Square } from "chess.js";
import type { ChessColor, ChessView, Guest } from "../lib/protocol";

const WAIT_MS = 3 * 60_000;
const GAME_MS = 10 * 60_000;
const RECONNECT_MS = 60_000;
const RESULT_MS = 30_000;

type Player = { share:boolean; id:string; name:string; connected:boolean; disconnectedAt?:number };
type Game = {
  id:string; board:Chess; white:Player; black?:Player;
  waitingUntil:number; endsAt?:number; lastMove?:{from:string;to:string};
  result?:string; finishedAt?:number;
};

/** A single optional chess table, independent of the room's group activity. */
export class ChessTable {
  private watchers=new Set<string>();
  private game:Game|null = null;

  opponent(id:string) {
    const g=this.game;
    if(!g || g.result) return null;
    if(g.white.id===id) return g.black?.id ?? null;
    if(g.black?.id===id) return g.white.id;
    return g.black ? null : g.white.id;
  }

  join(guest:Pick<Guest,"id"|"name">, now:number, allowed:(other:string)=>boolean, share=false) {
    this.tick(now);
    let g=this.game;
    if(!g || g.result){
      this.watchers.clear();
      this.game={id:randomUUID(),board:new Chess(),white:{id:guest.id,name:guest.name,connected:true,share},waitingUntil:now+WAIT_MS};
      return true;
    }
    if(g.white.id===guest.id || g.black?.id===guest.id){ this.reconnect(guest.id,now); return true; }
    if(g.black || !g.white.connected || !allowed(g.white.id))return false;
    g.black={id:guest.id,name:guest.name,connected:true,share};
    g.endsAt=now+GAME_MS;
    return true;
  }

  move(id:string, data:{gameId:string;from:string;to:string;promotion?:"q"|"r"|"b"|"n"}, now:number) {
    this.tick(now);
    const g=this.game;
    if(!g || g.id!==data.gameId || g.result || !g.black || !g.white.connected || !g.black.connected || !g.endsAt || now>=g.endsAt)return false;
    const color:ChessColor|null=g.white.id===id?"w":g.black.id===id?"b":null;
    if(!color || color!==g.board.turn())return false;
    try {
      const move=g.board.move({from:data.from as Square,to:data.to as Square,promotion:data.promotion});
      if(!move)return false;
      g.lastMove={from:move.from,to:move.to};
      if(g.board.isCheckmate())this.finish((g.board.turn()==="w"?"Black":"White")+" wins by checkmate.",now);
      else if(g.board.isStalemate())this.finish("Draw by stalemate.",now);
      else if(g.board.isInsufficientMaterial())this.finish("Draw by insufficient material.",now);
      else if(g.board.isThreefoldRepetition())this.finish("Draw by repetition.",now);
      else if(g.board.isDrawByFiftyMoves())this.finish("Draw by the fifty-move rule.",now);
      else if(g.board.isDraw())this.finish("Draw.",now);
      return true;
    } catch { return false; }
  }

  leave(id:string,now:number) {
    this.tick(now);
    const g=this.game;
    if(!g || g.result)return false;
    if(g.white.id!==id && g.black?.id!==id)return false;
    if(!g.black){this.game=null;return true;}
    this.finish((g.white.id===id?"Black":"White")+" wins by resignation.",now);
    return true;
  }

  block(a:string,b:string,now:number) {
    const g=this.game;
    if(g && (g.white.id===a||g.black?.id===a)) this.watchers.delete(b);
    if(g && (g.white.id===b||g.black?.id===b)) this.watchers.delete(a);
    if(g&&!g.result&&g.black&&((g.white.id===a&&g.black.id===b)||(g.white.id===b&&g.black.id===a)))this.finish("Game ended.",now);
  }

  disconnect(id:string,now:number) {
    this.watchers.delete(id);
    const g=this.game;
    if(!g || g.result)return;
    const p=g.white.id===id?g.white:g.black?.id===id?g.black:null;
    if(p && p.connected){p.connected=false;p.disconnectedAt=now;}
  }

  reconnect(id:string,now:number) {
    this.tick(now);
    const g=this.game;
    if(!g || g.result)return;
    const p=g.white.id===id?g.white:g.black?.id===id?g.black:null;
    if(p){p.connected=true;delete p.disconnectedAt;}
  }

  private finish(result:string,now:number) {if(this.game&&!this.game.result){this.game.result=result;this.game.finishedAt=now;}}

  /** Returns true if the visible state changed. */
  tick(now:number) {
    const g=this.game;
    if(!g)return false;
    if(g.result){if(now >= (g.finishedAt ?? now)+RESULT_MS){this.game=null;return true;}return false;}
    if(!g.black){
      if(now>=g.waitingUntil || (!g.white.connected && now >= (g.white.disconnectedAt ?? now)+RECONNECT_MS)){this.game=null;return true;}
      return false;
    }
    const whiteGone=!g.white.connected && now >= (g.white.disconnectedAt ?? now)+RECONNECT_MS;
    const blackGone=!g.black.connected && now >= (g.black.disconnectedAt ?? now)+RECONNECT_MS;
    if(whiteGone || blackGone){
      const result=!g.white.connected&&!g.black.connected?"Game ended: both players disconnected.":(whiteGone?"Black":"White")+" wins: opponent disconnected.";
      this.finish(result,now);return true;
    }
    if(g.endsAt!==undefined && now>=g.endsAt){this.finish("Time is up. The game is unfinished.",now);return true;}
    return false;
  }

  get active() { return !!this.game && !this.game.result; }
  get waiting() { return this.game && !this.game.black ? this.game.id : null; }
  get players() { const g=this.game; return g?.black ? [g.white.id,g.black.id] : []; }

  listing(id:string,blocked:Set<string>){
    const g=this.game;
    if(!g?.black || !g.white.share || !g.black.share || g.result || !g.endsAt ||
        this.players.some(p=>p===id||blocked.has(p)))return;
    return {id:g.id,players:this.players,white:g.white.name,black:g.black.name,endsAt:g.endsAt,watchers:this.watchers.size};
  }

  watch(id:string,game:string,watching:boolean,blocked:Set<string>){
    if(game!==this.game?.id)return false;
    if(!watching) return this.watchers.delete(id);
    if(!this.listing(id,blocked))return false;
    this.watchers.add(id);
    return true;
  }

  view(id:string, blocked:Set<string>):ChessView|null {
    const g=this.game;if(!g)return null;
    const mine=g.white.id===id||g.black?.id===id;
    const shared=g.white.share&&g.black?.share;
    if (!mine && (blocked.has(g.white.id) || (g.black && (!shared||blocked.has(g.black.id)||!this.watchers.has(id))))) return null;
    const opponentId=mine?(g.white.id===id?g.black?.id:g.white.id):undefined;
    const player=(p:Player|undefined)=>p?{name:blocked.has(p.id)?"Blocked guest":p.name,connected:p.connected}:null;
    const offline=[g.white,g.black].filter((p):p is Player=>!!p&&!p.connected&&p.disconnectedAt!==undefined);
    const reconnectUntil=offline.length?Math.min(...offline.map(p=>p.disconnectedAt!+RECONNECT_MS)):undefined;
    return {opponentId,spectators:shared?this.watchers.size:undefined,id:g.id,fen:g.board.fen(),status:g.result?"finished":g.black?"playing":"waiting",white:player(g.white),black:player(g.black),me:g.white.id===id?"w":g.black?.id===id?"b":null,turn:g.board.turn(),check:g.board.isCheck(),lastMove:g.lastMove,result:g.result,endsAt:g.endsAt,reconnectUntil};
  }
}
