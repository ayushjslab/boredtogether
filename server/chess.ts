import { randomUUID } from "node:crypto";
import { Chess, type Square } from "chess.js";
import type { ChessColor, ChessView, Guest } from "../lib/protocol";

const WAIT_MS = 3 * 60_000;
const GAME_MS = 10 * 60_000;
const RECONNECT_MS = 60_000;
const RESULT_MS = 30_000;

type Player = { id:string; name:string; connected:boolean; disconnectedAt?:number };
type Game = {
  id:string; board:Chess; white:Player; black?:Player;
  waitingUntil:number; endsAt?:number; lastMove?:{from:string;to:string};
  result?:string; finishedAt?:number;
};

/** A single optional chess table, independent of the room's group activity. */
export class ChessTable {
  private game:Game|null = null;

  opponent(id:string) {
    const g=this.game;
    if(!g || g.result) return null;
    if(g.white.id===id) return g.black?.id ?? null;
    if(g.black?.id===id) return g.white.id;
    return g.black ? null : g.white.id;
  }

  join(guest:Pick<Guest,"id"|"name">, now:number, allowed:(other:string)=>boolean) {
    this.tick(now);
    let g=this.game;
    if(!g || g.result){
      this.game={id:randomUUID(),board:new Chess(),white:{id:guest.id,name:guest.name,connected:true},waitingUntil:now+WAIT_MS};
      return true;
    }
    if(g.white.id===guest.id || g.black?.id===guest.id){ this.reconnect(guest.id,now); return true; }
    if(g.black || !g.white.connected || !allowed(g.white.id))return false;
    g.black={id:guest.id,name:guest.name,connected:true};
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
    if(g&&!g.result&&g.black&&((g.white.id===a&&g.black.id===b)||(g.white.id===b&&g.black.id===a)))this.finish("Game ended.",now);
  }

  disconnect(id:string,now:number) {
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

  view(id:string, blocked:Set<string>):ChessView|null {
    const g=this.game;if(!g)return null;
    const player=(p:Player|undefined)=>p?{name:blocked.has(p.id)?"Blocked guest":p.name,connected:p.connected}:null;
    const offline=[g.white,g.black].filter((p):p is Player=>!!p&&!p.connected&&p.disconnectedAt!==undefined);
    const reconnectUntil=offline.length?Math.min(...offline.map(p=>p.disconnectedAt!+RECONNECT_MS)):undefined;
    return {id:g.id,fen:g.board.fen(),status:g.result?"finished":g.black?"playing":"waiting",white:player(g.white),black:player(g.black),me:g.white.id===id?"w":g.black?.id===id?"b":null,turn:g.board.turn(),check:g.board.isCheck(),lastMove:g.lastMove,result:g.result,endsAt:g.endsAt,reconnectUntil};
  }
}
