import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { Ack, ClientEvents, Guest } from "../lib/protocol";
import { createRoom } from "../server/room";
import { MemoryStore } from "../server/store";

class Peer extends EventEmitter {
  connected = true;
  disconnect() {
    this.connected = false;
    this.emit("disconnect");
  }
  send(text: string) {
    return new Promise<Parameters<Ack>[0]>(resolve => {
      const args: Parameters<ClientEvents["chat:send"]> = [{ text }, resolve];
      this.emit("chat:send", ...args);
    });
  }
}

test("invalid and throttled sends do not consume database reads", async () => {
  const store = new MemoryStore();
  let lookups = 0;
  store.banned = async () => { lookups++; return false; };
  const room = await createRoom(store, {capacity: 2, cooldown: 0});
  const peer = new Peer();
  room.connect(peer, {id: randomUUID(), name: "Cedar", avatar: "sky", mood: ""}, []);
  assert.equal((await peer.send(" ")).error, "Invalid input");
  const replies = await Promise.all(Array.from({length: 8}, (_, i) => peer.send("Message " + i)));
  assert.equal(replies.filter(r => r.ok).length, 4);
  assert.equal(replies.filter(r => r.error === "Slow down a little").length, 4);
  assert.equal(lookups, 4);
  peer.disconnect();
});

test("a replacement connection invalidates an action waiting on storage", async () => {
  const store = new MemoryStore();
  const started = Promise.withResolvers<void>();
  const suspended = Promise.withResolvers<boolean>();
  store.banned = () => { started.resolve(); return suspended.promise; };
  const room = await createRoom(store, {capacity: 2, cooldown: 0});
  const first = new Peer(), second = new Peer();
  const guest: Guest = {id: randomUUID(), name: "Moss", avatar: "mint", mood: ""};
  room.connect(first, guest, []);
  const result = first.send("Old tab");
  await started.promise;
  room.connect(second, guest, []);
  suspended.resolve(false);
  assert.equal((await result).error, "Session unavailable");
  assert.equal((await second.send("New tab")).ok, true);
  assert.deepEqual((await store.messages()).map(m => m.text), ["New tab"]);
  second.disconnect();
});

test("the 40 guest limit rejects overflow and releases a seat without counting duplicate tabs", async () => {
  const store = new MemoryStore();
  const room = await createRoom(store, {capacity: 40, cooldown: 0});
  const users = Array.from({length: 41}, () => ({id:randomUUID(),name:"Guest",avatar:"mint" as const,mood:""}));
  const peers = users.map(() => new Peer());
  // Admission is synchronous in the authoritative room, including simultaneous upgrades.
  await Promise.all(users.map((guest,i) => Promise.resolve().then(()=>room.connect(peers[i],guest,[]))));
  assert.equal(room.memberCount(),40);
  assert.equal(room.active().size,40);
  assert.equal(peers[40].connected,false);
  assert.equal(room.available(),false);
  assert.equal(room.available(users[0].id),true);
  const replacement = new Peer();
  room.connect(replacement,users[0],[]);
  assert.equal(peers[0].connected,false);
  assert.equal(room.memberCount(),40);
  peers[1].disconnect();
  assert.equal(room.available(),true);
  const admitted = new Peer();
  room.connect(admitted,users[40],[]);
  assert.equal(admitted.connected,true);
  assert.equal(room.memberCount(),40);
  for(const p of [...peers,replacement,admitted]) if(p.connected)p.disconnect();
  assert.equal(room.memberCount(),0);
  await room.shutdown();
});

test("racing connections with the same initial nickname are distinct and persisted",async()=>{
 const store=new MemoryStore();const room=await createRoom(store,{capacity:4,cooldown:0});
 const first:Guest={id:randomUUID(),name:"Alex",avatar:"mint",mood:""};
 const second:Guest={id:randomUUID(),name:"aLeX",avatar:"sky",mood:""};
 await store.saveGuest(first);await store.saveGuest(second);
 const a=new Peer(),b=new Peer();
 const snapshot=new Promise<import("../lib/protocol").RoomState>(resolve=>a.once("room:state",resolve));
 room.connect(a,first,[]);room.connect(b,second,[]);
 const state=await snapshot;
 assert.deepEqual(state.people.map(p=>p.name),["Alex","aLeX 2"]);
 await room.enqueue(()=>{});
 assert.equal((await store.guest(second.id))!.name,"aLeX 2");
 a.disconnect();b.disconnect();await room.shutdown();
});
