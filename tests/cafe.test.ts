import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Ack, Guest, RoomState } from "../lib/protocol";
import { createRoom } from "../server/room";
import { MemoryStore } from "../server/store";

class Peer extends EventEmitter {
  connected = true;
  state: RoomState | null = null;
  constructor() {
    super();
    this.on("room:state", (state) => {
      this.state = state;
    });
  }
  disconnect() {
    this.connected = false;
    this.emit("disconnect");
  }
  call(event: string, data?: unknown) {
    return new Promise<Parameters<Ack>[0]>((resolve) => {
      if (data === undefined) this.emit(event, resolve);
      else this.emit(event, data, resolve);
    });
  }
}
async function waitFor(fn: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("Timed out waiting for room state");
}
function guest(name: string): Guest {
  return { id: randomUUID(), name, avatar: "mint", mood: "" };
}

async function setup(count = 5) {
  const store = new MemoryStore(),
    room = await createRoom(store, { capacity: 8, cooldown: 0 });
  const guests = Array.from({ length: count }, (_, i) => guest("Guest" + i));
  for (const g of guests) await store.saveGuest(g);
  const peers = guests.map((g) => {
    const p = new Peer();
    room.connect(p, g, []);
    return p;
  });
  await waitFor(() => peers.every((p) => !!p.state?.cafe));
  return { store, room, peers, guests };
}
const act = (p: Peer, data: unknown) => p.call("cafe:action", data);
test("table membership, privacy, contention, reconnect, host and conversation cleanup", async () => {
  const { room, peers, guests } = await setup();
  const [a, b, c, d, e] = peers;
  const sit = { type: "sit", table: 1 };
  const joined = await Promise.all(peers.map((p) => act(p, sit)));
  assert.deepEqual(
    joined.map((v) => v.ok),
    [true, true, true, true, false],
  );
  await waitFor(() => !!a.state?.cafe?.seat);
  const token = a.state!.cafe!.seat!.token;
  const say = { type: "say", text: "private text", token };
  assert.equal((await act(e, say)).ok, false);
  assert.equal((await act(a, say)).ok, true);
  await waitFor(() => b.state?.cafe?.seat?.messages.length === 1);
  assert.ok(!JSON.stringify(e.state).includes("private text"));
  assert.equal((await act(a, { type: "configure", token, closed: true, name: "Drawing" })).ok, true);
  b.disconnect();
  const replacement = new Peer();
  room.connect(replacement, guests[1], []);
  await waitFor(() => replacement.state?.cafe?.seat?.messages.length === 1);
  assert.equal((await act(c, { type: "sit", table: 2 })).ok, true);
  assert.equal((await act(e, sit)).ok, false);
  for (const p of [a, replacement, d])
    assert.equal((await act(p, { type: "stand", token: p.state!.cafe!.seat!.token })).ok, true);
  assert.equal((await act(e, sit)).ok, true);
  await waitFor(() => !!e.state?.cafe?.seat);
  assert.deepEqual(e.state?.cafe?.seat?.messages, []);
  assert.equal((await act(a, say)).ok, false);
  await room.shutdown();
});
test("both players opt in, watchers cannot play, blocks revoke invitations and watch access", async () => {
  const {
    peers: [a, b, c],
    guests: [ga, gb, gc],
  } = await setup(3);
  const challenge = { type: "challenge", target: gb.id, share: true };
  const respond = async (share: boolean) => {
    assert.equal((await act(a, challenge)).ok, true);
    await waitFor(() => !!b.state?.cafe?.invite);
    assert.equal(
      (await act(b, { type: "respond", invite: b.state!.cafe!.invite!.id, accept: true, share })).ok,
      true,
    );
    await waitFor(() => a.state?.chess?.status === "playing");
    return a.state!.chess!.id;
  };
  const privateId = await respond(false);
  assert.equal(c.state!.chess, null);
  assert.equal((await act(c, { type: "watch", game: privateId, watching: true })).ok, false);
  await a.call("chess:leave");
  await waitFor(() => a.state?.chess?.status === "finished");
  const game = await respond(true);
  assert.equal(c.state!.cafe?.match?.id, game);
  assert.equal((await act(c, { type: "watch", game, watching: true })).ok, true);
  assert.equal((await c.call("chess:move", { gameId: game, from: "e2", to: "e4" })).ok, false);
  assert.equal((await a.call("chess:move", { gameId: game, from: "e2", to: "e4" })).ok, true);
  await waitFor(() => c.state?.chess?.lastMove?.to === "e4");
  assert.equal(a.state!.chess?.spectators, 1);
  await a.call("user:block", gc.id);
  await waitFor(() => c.state?.chess === null && a.state?.chess?.spectators === 0);
  await a.call("chess:leave");
  assert.equal((await act(c, { ...challenge, target: ga.id })).ok, false);
});

test("durable ballot, notes, moderation, favorite and private passport survive reconnection", async () => {
  const {
    room,
    store,
    guests,
    peers: [a, b],
  } = await setup(2);
  const day = a.state!.cafe!.poll.day;
  const vote = { type: "vote", day, choice: 1 };
  assert.deepEqual(
    (await Promise.all([act(a, vote), act(a, vote)])).map((r) => r.ok),
    [true, false],
  );
  assert.equal((await act(a, { type: "favorite", seat: 4 })).ok, true);
  const post = { type: "post", text: "Chess before dinner?", kind: "notice", chess: true };
  assert.equal((await act(a, post)).ok, true);
  assert.equal((await act(a, post)).ok, false);
  assert.equal((await act(a, { ...post, text: "x".repeat(181) })).ok, false);
  await waitFor(() => !!b.state?.cafe?.notice.items[0]);
  const id = b.state!.cafe!.notice.items[0].id;
  assert.equal((await act(b, { type: "erase", id })).ok, false);
  assert.equal(b.state!.cafe?.poll.results, undefined);
  assert.deepEqual(a.state!.cafe?.poll.results, [0, 1]);
  assert.equal(b.state!.cafe?.passport?.favorite, null);
  assert.equal((await act(b, { type: "report", id })).ok, true);
  assert.equal((await store.notes("pending"))[0].id, id);
  assert.equal((await store.reports())[0].evidence.text, post.text);
  assert.equal((await act(a, { ...post, kind: "book", text: "Thanks for the game!" })).ok, true);
  await room.shutdown();
  const restarted = await createRoom(store, { capacity: 4, cooldown: 0 });
  const next = new Peer();
  restarted.connect(next, guests[0], []);
  await waitFor(() => !!next.state?.cafe?.passport);
  assert.deepEqual(next.state!.cafe?.poll.results, [0, 1]);
  assert.equal((await act(next, vote)).ok, false);
  assert.equal(next.state!.cafe?.passport?.favorite, 4);
  assert.equal(next.state!.cafe?.passport?.days, 1);
  assert.equal(next.state!.cafe?.notice.items.length, 0);
  assert.equal((await act(next, { type: "erase", id: next.state!.cafe!.book.items[0].id })).ok, true);
  assert.equal((await act(next, { type: "reset" })).ok, true);
  assert.equal((await store.passport(guests[0].id))?.days, 0);
  assert.equal((await store.notes("approved")).length, 0);
});
test("device codes expire, are single-use and are not issued to anonymous callers", async () => {
  const { DeviceSessions } = await import("../server/device");
  const store = new MemoryStore(),
    sessions = new DeviceSessions(store),
    g = guest("Harbor");
  await store.saveGuest(g);
  await assert.rejects(sessions.handle(null, { action: "pair" }));
  const pair = await sessions.handle(g.id, { action: "pair" });
  const data = { action: "redeem", code: pair.data.code, age: true, rules: true };
  const results = await Promise.allSettled([sessions.handle(null, data), sessions.handle(null, data)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const original = Date.now;
  const another = await sessions.handle(g.id, { action: "pair" });
  try {
    Date.now = () => original() + 121000;
    await assert.rejects(sessions.handle(null, { ...data, code: another.data.code }));
  } finally {
    Date.now = original;
  }
});

test("blocks revoke the seat, cancel pending challenges and persist after the blocker signs off", async () => {
  const {
    store,
    room,
    peers: [a, b],
    guests: [ga, gb],
  } = await setup(2);
  const sit = { type: "sit", table: 4 };
  await act(a, sit);
  await act(b, sit);
  await act(a, { type: "post", kind: "book", text: "Morning everyone", chess: false });
  await act(b, { type: "challenge", target: ga.id, share: false });
  await waitFor(() => !!a.state?.cafe?.invite && !!a.state.cafe.seat);
  const invite = a.state!.cafe!.invite!.id;
  await a.call("user:block", gb.id);
  await waitFor(() => a.state?.cafe?.seat === null);
  assert.equal((await act(a, { type: "respond", invite, accept: true, share: false })).ok, false);
  assert.equal((await act(a, sit)).ok, false);
  assert.equal((await act(b, { type: "challenge", target: ga.id, share: false })).ok, false);
  a.disconnect();
  b.disconnect();
  const client = new Peer();
  room.connect(client, gb, [], await store.blockedBy(gb.id));
  await waitFor(() => !!client.state);
  assert.equal(client.state?.cafe?.book.items.length, 0);
});
test("expiry releases disconnected seats and hides notices without dropping longer-lived notes", async () => {
  const { Tables } = await import("../server/tables");
  const { Community } = await import("../server/community");
  const store = new MemoryStore(),
    owner = guest("April");
  const tables = new Tables(() => false),
    community = new Community(store, () => false);
  const now = Date.now();
  await community.rollover(new Date(now).toISOString().slice(0, 10));
  const person = { ...owner, x: 0.5, y: 0.6, seat: null, typing: false };
  await tables.act(person, { type: "sit", table: 1 }, store);
  await tables.act(person, { type: "say", token: tables.view(owner.id).seat!.token, text: "Tea?" }, store);
  tables.disconnect(owner.id);
  assert.equal(tables.tick(now + 1000), false);
  assert.equal(tables.tick(now + 31000), true);
  assert.equal(tables.view(owner.id).seat, null);
  for (const kind of ["notice", "book"] as const)
    await community.act(person, { type: "post", kind, text: "Chess at the window", chess: false });
  const later = now + 10801000;
  community.tick(later);
  assert.equal(community.view(owner.id, later).notice.items.length, 0);
  assert.equal(community.view(owner.id, later).book.items.length, 1);
});
