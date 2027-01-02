import { randomUUID } from "node:crypto";
import { tableX, type CafeAction, type CafeView } from "../lib/cafe";
import type { Guest, Message, Person } from "../lib/protocol";
import type { Store } from "./store";

export class CafeError extends Error {}
type Seat = { token: string; until?: number };
type Table = {
  id: number;
  name: string;
  closed: boolean;
  seats: Map<string, Seat>;
  messages: Message[];
};
export function checkText(text: string) {
  if (/https?:\/\/|www\.|\b(?:kill yourself|kys)\b/i.test(text.normalize("NFKC")))
    throw new CafeError("Please keep conversations safe and link-free.");
}
export async function report(store: Store, reporter: string, evidence: Message, reason: string) {
  await store.report({
    id: randomUUID(),
    reporter,
    target: evidence.author.id,
    messageId: evidence.id,
    reason,
    evidence,
    created: Date.now(),
    status: "open",
  });
}

export class Tables {
  private tables: Table[] = [1, 2, 3, 4].map((id) => ({
    id,
    name: "",
    closed: false,
    seats: new Map(),
    messages: [],
  }));
  constructor(private blocked: (a: string, b: string) => boolean) {}
  at(id: string) {
    return this.tables.find((t) => t.seats.has(id));
  }
  leave(id: string) {
    const t = this.at(id);
    if (!t) return;
    t.seats.delete(id);
    if (!t.seats.size) {
      t.messages = [];
      t.name = "";
      t.closed = false;
    }
  }
  block(id: string, target: string) {
    if (this.at(id)?.seats.has(target)) this.leave(id);
  }
  disconnect(id: string) {
    const seat = this.at(id)?.seats.get(id);
    if (seat) seat.until = Date.now() + 30_000;
  }
  reconnect(id: string) {
    this.tick(Date.now());
    const t = this.at(id);
    if (!t) return;
    if (this.excluded(t, id)) return this.leave(id);
    delete t.seats.get(id)!.until;
  }
  tick(now: number) {
    let changed = false;
    for (const t of this.tables) {
      for (const [id, seat] of t.seats)
        if (seat.until && now >= seat.until) {
          this.leave(id);
          changed = true;
        }
      const count = t.messages.length;
      t.messages = t.messages.filter((m) => now - m.created < 3_600_000);
      if (count !== t.messages.length) changed = true;
    }
    return changed;
  }
  remove(messageId: string) {
    for (const t of this.tables) t.messages = t.messages.filter((m) => m.id !== messageId);
  }
  private excluded(t: Table, id: string) {
    return [...t.seats.keys()].some((other) => this.blocked(id, other));
  }
  position(id: string) {
    const t = this.at(id);
    if (!t) return {};
    const index = [...t.seats.keys()].indexOf(id);
    return { x: tableX(t.id) + [-0.05, 0.05, -0.085, 0.085][index], y: index < 2 ? 0.72 : 0.87 };
  }
  view(id: string): Pick<CafeView, "tables" | "seat"> {
    const mine = this.at(id);
    return {
      tables: this.tables.map((t) => ({
        id: t.id,
        name: this.excluded(t, id) ? "" : t.name,
        closed: t.closed,
        unavailable: this.excluded(t, id),
        occupants: [...t.seats.keys()],
      })),
      seat: mine
        ? {
            table: mine.id,
            token: mine.seats.get(id)!.token,
            messages: mine.messages.filter((m) => !this.blocked(id, m.author.id)),
          }
        : null,
    };
  }
  async act(person: Person, action: CafeAction, store: Store) {
    const { id, name, avatar, mood } = person;
    const mine = this.at(id);
    if (action.type === "sit") {
      const t = this.tables[action.table - 1];
      if (t === mine) return;
      if (t.closed || this.excluded(t, id)) throw new CafeError("Table unavailable");
      if (t.seats.size >= 4) throw new CafeError("Table full");
      // Validate the destination first so a failed switch never loses the original seat.
      this.leave(id);
      t.seats.set(id, { token: randomUUID() });
      person.seat = null;
      return;
    }
    if (!mine || !mine.seats.has(id) || ("token" in action && action.token !== mine.seats.get(id)?.token))
      throw new CafeError("Your seat has changed.");
    switch (action.type) {
      case "stand":
        this.leave(id);
        break;
      case "configure":
        if (mine.seats.keys().next().value !== id)
          throw new CafeError("Only the host can change this table.");
        checkText(action.name);
        mine.name = action.name;
        mine.closed = action.closed;
        break;
      case "say": {
        checkText(action.text);
        const author: Guest = { id, name, avatar, mood };
        const previous = [...mine.messages].reverse().find((m) => m.author.id === id);
        if (previous?.text.toLowerCase() === action.text.toLowerCase())
          throw new CafeError("Please avoid repeating messages");
        mine.messages.push({
          id: randomUUID(),
          author,
          text: action.text,
          created: Date.now(),
          replyTo: null,
          reactions: {},
        });
        if (mine.messages.length > 40) mine.messages.shift();
        break;
      }
      case "flag": {
        const m = mine.messages.find((m) => m.id === action.id);
        if (!m || m.author.id === id || this.blocked(id, m.author.id))
          throw new CafeError("Message unavailable");
        await report(store, id, { ...m, source: "table" }, "Table chat");
        break;
      }
      default:
        throw new CafeError("Action unavailable");
    }
  }
}
