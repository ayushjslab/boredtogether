import { randomUUID } from "node:crypto";
import { utcDay, type Person } from "../lib/protocol";
import type { CafeAction, Entries, Passport } from "../lib/cafe";
import type { Store, Note } from "./store";
import { CafeError, checkText, report } from "./tables";

const questions = [
  ["Which would you rather have more of?", "Free time", "Money"],
  ["How does 3 AM feel?", "Peaceful", "Too late"],
  ["What matters more in chess?", "Talent", "Practice"],
  ["Would you go offline for a year for ₹10 lakh?", "Deal", "Pass"],
  ["Where would you sit on a rainy day?", "Window seat", "By the fire"],
  ["Pick a travel companion.", "A close friend", "A good book"],
  ["One free café refill. What are you having?", "Tea", "Coffee"],
  ["A free afternoon in town. Where first?", "Bookshop", "Arcade"],
  ["Which view would you wake up to?", "Mountains", "Ocean"],
  ["What would you rather learn?", "A new language", "An instrument"],
  ["Choose a superpower for one day.", "Fly", "Pause time"],
  ["How would you spend a surprise day off?", "Sleep in", "Take a trip"],
  ["What should Mochi do today?", "Nap in the sun", "Chase a leaf"],
  ["What would you order to share?", "Cinnamon rolls", "Garlic bread"],
];
const life = (n: Note) => (n.kind === "notice" ? 10_800_000 : 604_800_000);
type Kind = "book" | "notice";
const fresh = (day: string): Passport => ({ last: day, days: 0, games: 0, favorite: null });

export class Community {
  private day = "";
  private votes = new Map<string, number>();
  private totals = [0, 0];
  private passports = new Map<string, Passport>();
  private notes: Note[] = [];
  private pages = new Map<string, Partial<Record<Kind, number>>>();
  private cat?: { text: string; until: number };
  constructor(
    private store: Store,
    private blocked: (a: string, b: string) => boolean,
  ) {}
  async refreshNotes() {
    this.notes = await this.store.notes("approved");
  }
  legacy() {
    return this.notes.filter((n) => !n.kind).map(({ id, text }) => ({ id, text }));
  }
  async rollover(day: string) {
    const votes = await this.store.votes(day);
    this.votes = new Map(votes);
    this.totals = [0, 0];
    for (const [, choice] of votes) this.totals[choice]++;
    this.day = day;
  }
  async visit(id: string) {
    const day = utcDay();
    const existing = await this.store.passport(id);
    if (existing?.last === day) {
      this.passports.set(id, existing);
      return;
    }
    await this.save([[id, { ...(existing ?? fresh(day)), last: day, days: (existing?.days ?? 0) + 1 }]]);
  }
  disconnect(id: string) {
    this.pages.delete(id);
    this.passports.delete(id);
  }
  private async save(entries: [string, Passport][]) {
    await this.store.savePassports(entries);
    for (const [id, p] of entries) this.passports.set(id, p);
  }
  async recordGame(ids: string[]) {
    const entries: [string, Passport][] = [];
    for (const id of ids) {
      const p = this.passports.get(id) ?? (await this.store.passport(id));
      if (!p) throw new CafeError("Passport unavailable");
      entries.push([id, { ...p, games: p.games + 1 }]);
    }
    await this.save(entries);
  }
  tick(now: number) {
    const before = this.notes.length;
    this.notes = this.notes.filter((n) => now < n.created + life(n));
    if (this.cat && this.cat.until <= now) {
      this.cat = undefined;
      return true;
    }
    return before !== this.notes.length;
  }
  private list(kind: Kind, id: string, now: number): Entries {
    const notes = this.notes.filter(
      (n) => n.kind === kind && n.created + life(n) > now && !this.blocked(id, n.guest),
    );
    const pages = Math.max(1, Math.ceil(notes.length / 4));
    const page = Math.min(pages - 1, this.pages.get(id)?.[kind] ?? 0);
    const items = notes.slice(page * 4, page * 4 + 4).map((n) => ({
      id: n.id,
      guest: n.guest,
      name: n.name ?? "Guest",
      text: n.text,
      created: n.created,
      chess: !!n.chess,
    }));
    return { items, page, pages };
  }
  view(id: string, now: number) {
    const [question, ...options] = questions[Math.floor(Date.parse(this.day) / 86400000) % questions.length];
    const choice = this.votes.get(id);
    return {
      passport: this.passports.get(id),
      cat: this.cat,
      book: this.list("book", id, now),
      notice: this.list("notice", id, now),
      poll: {
        day: this.day,
        question,
        options,
        choice,
        results: choice === undefined ? undefined : [...this.totals],
      },
    };
  }
  async act(person: Person, d: CafeAction) {
    const { id, name } = person,
      now = Date.now();
    switch (d.type) {
      case "cat": {
        if (this.cat && this.cat.until > now) throw new CafeError("Give Mochi a moment.");
        const replies = d.wave
          ? ["Mochi blinks slowly", "Mochi waves a paw"]
          : ["Mochi purrs", "Mochi stretches", "Mochi curls up"];
        this.cat = { until: now + 3500, text: replies[Math.floor(Math.random() * replies.length)] };
        return;
      }
      case "favorite":
      case "reset": {
        const p = this.passports.get(id);
        if (!p) throw new CafeError("Passport unavailable");
        await this.save([[id, d.type === "reset" ? fresh(utcDay()) : { ...p, favorite: d.seat }]]);
        return;
      }
      case "vote": {
        if (d.day !== this.day || d.day !== utcDay()) throw new CafeError("Today's question has changed.");
        if (this.votes.has(id) || !(await this.store.vote(this.day, id, d.choice)))
          throw new CafeError("You already voted today.");
        this.votes.set(id, d.choice);
        this.totals[d.choice]++;
        return;
      }
      case "page":
        this.pages.set(id, { ...this.pages.get(id), [d.kind]: d.page });
        return;
      case "post": {
        checkText(d.text);
        if (
          this.notes.some(
            (n) =>
              n.guest === id &&
              n.kind === d.kind &&
              (n.created > now - 60000 || n.text.toLowerCase() === d.text.toLowerCase()),
          )
        )
          throw new CafeError("Wait a minute and write something new.");
        const note: Note = {
          id: randomUUID(),
          guest: id,
          name,
          text: d.text,
          created: now,
          status: "approved",
          kind: d.kind,
          chess: d.kind === "notice" && d.chess,
        };
        await this.store.addNote(note);
        this.notes = [note, ...this.notes].slice(0, 100);
        this.pages.set(id, { ...this.pages.get(id), [d.kind]: 0 });
        return;
      }
      case "erase":
      case "report": {
        const entry = this.notes.find((n) => n.id === d.id && n.kind && n.created + life(n) > now);
        if (!entry || this.blocked(id, entry.guest) || (entry.guest === id) !== (d.type === "erase"))
          throw new CafeError("Entry unavailable");
        if (d.type === "erase") await this.store.deleteNote(entry.id);
        else {
          const guest = await this.store.guest(entry.guest);
          if (!guest) throw new CafeError("Guest unavailable");
          const { id: owner, avatar, mood } = guest;
          await report(
            this.store,
            id,
            {
              source: entry.kind,
              id: d.id,
              author: { id: owner, name: entry.name ?? guest.name, avatar, mood },
              text: entry.text,
              created: entry.created,
              reactions: {},
              replyTo: null,
            },
            "Reported café " + entry.kind,
          );
          await this.store.reviewNote(entry.id, "pending");
        }
        this.notes = this.notes.filter((n) => n.id !== d.id);
        return;
      }
      default:
        throw new CafeError("Action unavailable");
    }
  }
}
