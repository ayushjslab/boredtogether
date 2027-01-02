import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { ChessTable } from "../server/chess";

const white={id:"white",name:"Willow"},black={id:"black",name:"Birch"};
const allow=()=>true;
const view=(t:ChessTable,id="observer")=>t.view(id,new Set())!;
function play(t:ChessTable,id:string,from:string,to:string,now:number,promotion?:"q"|"r"|"b"|"n"){
 return t.move(id,{gameId:view(t).id,from,to,promotion},now);
}
function ready(){const t=new ChessTable();assert.ok(t.join(white,1000,allow));assert.ok(t.join(black,2000,allow));return t;}

test("one table pairs two humans and rejects extra players, stale or illegal moves",()=>{
 const t=new ChessTable();assert.equal(t.view("any",new Set()),null);
 assert.ok(t.join(white,1000,allow));assert.equal(view(t,"white").status,"waiting");
 assert.equal(t.join(black,1100,()=>false),false);
 assert.ok(t.join(black,1200,allow));assert.equal(view(t,"black").me,"b");
 assert.equal(t.join({id:"third",name:"Third"},1300,allow),false);
 assert.equal(play(t,"black","e7","e5",1500),false);
 assert.equal(play(t,"third","e2","e4",1500),false);
 assert.equal(play(t,"white","e2","e5",1500),false);
 assert.equal(t.move("white",{gameId:"old-game",from:"e2",to:"e4"},1500),false);
 assert.ok(play(t,"white","e2","e4",1600));assert.equal(view(t).turn,"b");
 assert.equal(play(t,"white","d2","d4",1700),false);
 assert.ok(play(t,"black","e7","e5",1800));
 assert.deepEqual(view(t).lastMove,{from:"e7",to:"e5"});
 assert.equal(t.leave("third",1900),false);assert.ok(t.leave("white",2000));
 assert.equal(view(t).result,"Black wins by resignation.");
 assert.equal(play(t,"black","a7","a6",2100),false);
});

test("legal checkmate, castling, en passant, promotion and repetition end correctly",()=>{
 let t=ready(),now=3000;
 for(const [id,from,to] of [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]])assert.ok(play(t,id,from,to,now++));
 assert.equal(view(t).result,"Black wins by checkmate.");
 t=ready();now=3000;
 for(const [id,from,to] of [["white","e2","e4"],["black","e7","e5"],["white","g1","f3"],["black","b8","c6"],["white","f1","c4"],["black","g8","f6"],["white","e1","g1"]])assert.ok(play(t,id,from,to,now++));
 let board=new Chess(view(t).fen);assert.equal(board.get("g1")?.type,"k");assert.equal(board.get("f1")?.type,"r");
 t=ready();now=3000;
 for(const [id,from,to] of [["white","e2","e4"],["black","a7","a6"],["white","e4","e5"],["black","d7","d5"],["white","e5","d6"]])assert.ok(play(t,id,from,to,now++));
 board=new Chess(view(t).fen);assert.equal(board.get("d6")?.type,"p");assert.equal(board.get("d5"),undefined);
 t=ready();
 const internal=t as unknown as {game:{board:Chess}};
 internal.game.board.load("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
 assert.ok(play(t,"white","a7","a8",3000,"n"));
 board=new Chess(view(t).fen);assert.equal(board.get("a8")?.type,"n");assert.match(view(t).result!,/insufficient material/);
 t=ready();now=3000;
 for(let i=0;i<2;i++)for(const [id,from,to] of [["white","g1","f3"],["black","g8","f6"],["white","f3","g1"],["black","f6","g8"]])assert.ok(play(t,id,from,to,now++));
 assert.equal(view(t).result,"Draw by repetition.");
});

test("reconnection, waiting, blocking, timeouts and cleanup don't strand the table",()=>{
 let t=ready();t.disconnect("white",3000);
 assert.equal(play(t,"black","e7","e5",4000),false);
 assert.equal(play(t,"white","e2","e4",4000),false);
 assert.equal(view(t).white?.connected,false);t.reconnect("white",5000);
 assert.ok(play(t,"white","e2","e4",5100));
 t.disconnect("white",6000);assert.equal(t.tick(65999),false);assert.equal(t.tick(66000),true);
 assert.match(view(t).result!,/Black wins: opponent disconnected/);
 assert.equal(t.tick(96000),true);assert.equal(t.view("x",new Set()),null);
 t=new ChessTable();t.join(white,1000,allow);t.disconnect("white",2000);t.tick(62000);assert.equal(t.view("x",new Set()),null);
 t=ready();t.block("white","black",3000);assert.equal(view(t).result,"Game ended.");
 t=ready();assert.equal(t.tick(602000),true);assert.match(view(t).result!,/unfinished/);
});
