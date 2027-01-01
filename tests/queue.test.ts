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
