import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Ack, Guest, RoomState } from "../lib/protocol";
import { createRoom } from "../server/room";
import { MemoryStore } from "../server/store";

class Peer extends EventEmitter {
 connected=true;state:RoomState|null=null;mentions:Array<{messageId:string;from:string;channel:string}>=[];
 constructor(){super();this.on("room:state",s=>{this.state=s;});this.on("chat:mention",m=>this.mentions.push(m));}
 disconnect(){this.connected=false;this.emit("disconnect");}
 call(event:string,data:unknown){return new Promise<Parameters<Ack>[0]>(resolve=>this.emit(event,data,resolve));}
}
async function waitFor(fn:()=>boolean){for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error("Timed out waiting for chat state");}
function guest(name:string):Guest{return {id:randomUUID(),name,avatar:"mint",mood:""};}

test("chat channels require adult opt-in, isolate messages and pings, and keep moderation scoped",async()=>{
 const store=new MemoryStore(),room=await createRoom(store,{capacity:4,cooldown:0});
 const alice=guest("Alice"),bob=guest("Bob 2"),a=new Peer(),b=new Peer();let bAgain:Peer|undefined;
 await store.saveGuest(alice);await store.saveGuest(bob);
 try{
  room.connect(a,alice,[]);room.connect(b,bob,[]);await waitFor(()=>!!a.state&&!!b.state);
  assert.equal((await a.call("chat:send",{text:"Hello @Bob 2!"})).ok,true);
  await waitFor(()=>b.mentions.length===1&&!!b.state?.messages.find(m=>m.text==="Hello @Bob 2!"));
  assert.equal(b.mentions[0].from,"Alice");
  assert.deepEqual(b.state!.messages.find(m=>m.text==="Hello @Bob 2!")!.mentions,[bob.id]);
  assert.equal((await b.call("chat:switch",{channel:"adult"})).ok,false);
  assert.equal((await b.call("chat:send",{channel:"adult",text:"Wrong channel"})).ok,false);
  assert.equal((await b.call("chat:switch",{channel:"adult",adultConsent:true})).ok,true);
  await waitFor(()=>b.state?.channel==="adult"&&a.state?.channel==="general");
  assert.equal(b.state!.messages.length,0);
  assert.equal(a.state!.mentionable.some(p=>p.id===bob.id),false);
  assert.equal((await b.call("chat:send",{channel:"adult",text:"A private-to-this-channel test"})).ok,true);
  await waitFor(()=>!!b.state?.messages.find(m=>m.text==="A private-to-this-channel test"));
  const adultId=b.state!.messages.at(-1)!.id;
  assert.ok(!JSON.stringify(a.state).includes("A private-to-this-channel test"));
  assert.equal((await a.call("chat:react",{id:adultId,emoji:"👋"})).ok,false);
  assert.equal((await a.call("report:send",{id:adultId,reason:"Review this"})).ok,false);
  assert.equal((await a.call("chat:send",{text:"Wrong reply",replyTo:adultId})).ok,false);
  assert.equal((await a.call("chat:send",{text:"@Bob 2, are you here?"})).ok,true);
  await waitFor(()=>!!a.state?.messages.find(m=>m.text.includes("are you here")));
  assert.equal(b.mentions.length,1);
  assert.equal((await a.call("chat:switch",{channel:"adult",adultConsent:true})).ok,true);
  await waitFor(()=>a.state?.channel==="adult"&&a.state.messages.some(m=>m.id===adultId));
  assert.equal((await a.call("chat:send",{channel:"adult",text:"Hello @Bob 2"})).ok,true);
  await waitFor(()=>b.mentions.length===2);
  assert.equal(b.mentions[1].channel,"adult");
  assert.equal((await b.call("user:block",alice.id)).ok,true);
  assert.equal((await a.call("chat:send",{channel:"adult",text:"Another @Bob 2 mention"})).ok,true);
  await waitFor(()=>a.state?.messages.some(m=>m.text.startsWith("Another"))??false);
  assert.equal(b.mentions.length,2);
  b.disconnect();bAgain=new Peer();room.connect(bAgain,bob,await store.blocks(bob.id));
  await waitFor(()=>bAgain?.state?.channel==="general");
  assert.ok(!JSON.stringify(bAgain.state).includes("A private-to-this-channel test"));
  assert.equal((await store.messages("adult")).length,3);
  assert.equal((await store.messages("general")).length,2);
 }finally{for(const p of [a,b,bAgain])if(p?.connected)p.disconnect();await room.shutdown();}
});
