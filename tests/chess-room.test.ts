import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Ack, Guest, RoomState } from "../lib/protocol";
import { createRoom } from "../server/room";
import { MemoryStore } from "../server/store";

class Peer extends EventEmitter {
 connected=true;
 state:RoomState|null=null;
 constructor(){super();this.on("room:state",state=>{this.state=state;});}
 disconnect(){this.connected=false;this.emit("disconnect");}
 call(event:string,data?:unknown){return new Promise<Parameters<Ack>[0]>(resolve=>{if(data===undefined)this.emit(event,resolve);else this.emit(event,data,resolve);});}
}
async function waitFor(fn:()=>boolean){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw new Error("Timed out waiting for room state");}
function guest(name:string):Guest{return {id:randomUUID(),name,avatar:"mint",mood:""};}

test("room serializes chess seating and moves, honors blocking, and restores a reconnecting player",async()=>{
 const store=new MemoryStore(),room=await createRoom(store,{capacity:4,cooldown:0});
 const guests=[guest("White"),guest("Black"),guest("Watcher")];
 for(const g of guests)await store.saveGuest(g);
 const [a,b,c]=guests.map(()=>new Peer());let restored:Peer|undefined;
 try{
  [a,b,c].forEach((p,i)=>room.connect(p,guests[i],[]));
  await waitFor(()=>!!a.state&&!!b.state&&!!c.state);
  const seats=await Promise.all([a.call("chess:join"),b.call("chess:join"),c.call("chess:join")]);
  assert.deepEqual(seats.map(r=>r.ok),[true,true,false]);
  await waitFor(()=>a.state?.chess?.status==="playing"&&b.state?.chess?.me==="b");
  const gameId=a.state!.chess!.id;
  assert.equal((await c.call("chess:move",{gameId,from:"e2",to:"e4"})).ok,false);
  assert.equal((await b.call("chess:move",{gameId,from:"e7",to:"e5"})).ok,false);
  const moves=await Promise.all([a.call("chess:move",{gameId,from:"e2",to:"e4"}),a.call("chess:move",{gameId,from:"e2",to:"e4"})]);
  assert.deepEqual(moves.map(r=>r.ok),[true,false]);
  await waitFor(()=>b.state?.chess?.lastMove?.to==="e4");
  assert.equal(c.state?.chess,null);
  assert.equal(c.state?.cafe?.match,undefined);
  assert.equal((await c.call("cafe:action",{type:"watch",game:gameId,watching:true})).ok,false);
  b.disconnect();await waitFor(()=>a.state?.chess?.black?.connected===false);
  restored=new Peer();room.connect(restored,guests[1],[]);
  await waitFor(()=>a.state?.chess?.black?.connected===true&&restored?.state?.chess?.me==="b");
  assert.equal((await restored.call("chess:move",{gameId,from:"e7",to:"e5"})).ok,true);
  await store.block(guests[1].id,guests[0].id);await room.refreshBlocks(guests[1].id);
  await waitFor(()=>a.state?.chess?.result==="Game ended.");
  assert.equal((await a.call("chess:move",{gameId,from:"g1",to:"f3"})).ok,false);
 }finally{
  for(const p of [a,b,c,restored])if(p?.connected)p.disconnect();
  await room.shutdown();
 }
});
