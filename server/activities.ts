import { randomUUID, randomInt } from "node:crypto";
import type { Activity, ActivityType, Placement } from "../lib/protocol";
import { threshold } from "../lib/protocol";
import { placementSchema } from "../lib/validation";

type Definition = { title: string; description: string; duration: number; min: number; options: string[] };
export const definitions: Record<ActivityType, Definition> = {
  "mystery-button": { title: "The Mystery Button", description: "Pick a button. The room gets whatever is behind it.", duration: 35000, min: 2, options: ["Amber", "Indigo", "Mint"] },
  "crowd-control": { title: "Crowd Control", description: "Guide Pip to the door. The room chooses a move every five seconds.", duration: 60000, min: 2, options: ["Left", "Right", "Jump", "Open door"] },
  "collective-world": { title: "Collective World", description: "Build a tiny world together. Choose an object and an empty square.", duration: 90000, min: 2, options: [] },
  "room-mystery": { title: "Room vs Mystery", description: "", duration: 120000, min: 2, options: [] },
  "great-divide": { title: "The Great Divide", description: "", duration: 45000, min: 2, options: [] }
};
const mysteries = [
  { description: "A ceramic moon vanished from the café shelf overnight. Who moved it?", options: ["The cleaner", "The baker", "The owner"], answer: 1, clues: ["There was flour on the empty shelf.", "The cleaner left before the last batch went in.", "The moon is now serving as a weight on a pastry press."] },
  { description: "The rooftop clock stopped at noon every day. Why?", options: ["A loose battery", "A shadow sensor", "A mischievous cat"], answer: 1, clues: ["The clock worked at night.", "At noon a sign casts a square shadow over its sensor.", "Moving the sign made the clock run again."] },
  { description: "A paper boat appeared in the fountain each morning. Who sent it?", options: ["The librarian", "The gardener", "The fountain pump"], answer: 0, clues: ["Each boat was folded from old bookmarks.", "The library opens before the garden gate.", "A note inside one boat mentioned the return desk."] }
];
const divides = [
  ["Understand every language or master every instrument?", "Every language", "Every instrument"],
  ["Live in a floating city or an underground city?", "Floating city", "Underground city"],
  ["A week without music or without movies?", "No music", "No movies"],
  ["Explore the deep ocean or the far side of the moon?", "Deep ocean", "Far side of the moon"],
  ["Pause time or rewind ten seconds?", "Pause time", "Rewind ten seconds"]
];
const surprises = ["A shower of tiny stars drifts across the lounge.", "A sleepy moon lights up the café window.", "A flock of imaginary paper birds visits the roof.", "The café turns mint green for a moment.", "A tiny creature leaves a trail of sparkles."];
type Run = { id: string; type: ActivityType; starts: number; ends: number; description: string; options: string[]; clues: string[]; answer: number; joined: Set<string>; votes: Map<string, number>; placements: Placement[]; placed: Set<string>; position: number; round: number; result?: string; lastRound: number; solo: boolean; effects: number[]; effect?: number };
export class ActivityEngine {
  current: Run | null = null;
  cooldownUntil = 0;
  private votes = new Map<string, number>();
  private index = 0;
  constructor(private cooldownMs = 30000, private voteTtl = 60000) {}
  prune(active: Set<string>, now: number) {
    for (const [id, t] of this.votes) if (!active.has(id) || now - t > this.voteTtl) this.votes.delete(id);
  }
  reconcile(active: Set<string>, now: number) {
    this.prune(active, now);
    if (!this.current && active.size >= 2 && now >= this.cooldownUntil && this.votes.size >= threshold(active.size)) this.start(undefined, now);
  }
  voting(id: string) { return this.votes.has(id); }
  voteCount() { return this.votes.size; }
  toggle(id: string, active: Set<string>, required: number, now: number) {
    this.prune(active, now);
    if (!active.has(id) || this.current || now < this.cooldownUntil || active.size < 2) return false;
    if (this.votes.has(id)) { this.votes.delete(id); return true; }
    this.votes.set(id, now);
    if (this.votes.size >= required) this.start(undefined, now);
    return true;
  }
  start(type: ActivityType | undefined, now: number, solo = false) {
    if (this.current || now < this.cooldownUntil) return false;
    const types = Object.keys(definitions) as ActivityType[];
    const t = type ?? types[this.index++ % types.length];
    const d = definitions[t]; let description = d.description, options = [...d.options], clues: string[] = [], answer = -1;
    if (t === "room-mystery") {
      const m = mysteries[randomInt(mysteries.length)]; description = m.description; options = m.options; clues = m.clues; answer = m.answer;
    }
    if (t === "great-divide") {
      const q = divides[randomInt(divides.length)]; description = q[0]; options = q.slice(1);
    }
    const starts = now + 3000;
    this.current = { id: randomUUID(), type: t, starts, ends: starts + d.duration, description, options, clues, answer, joined: new Set(), votes: new Map(), placements: [], placed: new Set(), position: 1, round: 0, lastRound: 0, solo, effects: [randomInt(surprises.length), randomInt(surprises.length), randomInt(surprises.length)] };
    this.votes.clear(); return true;
  }
  join(id: string) {
    if (!this.current || this.current.result) return false;
    this.current.joined.add(id); return true;
  }
  action(id: string, data: { option?: number; x?: number; y?: number; type?: Placement["type"] }, now: number) {
    const r = this.current;
    if (!r || !r.joined.has(id) || now < r.starts || now >= r.ends || r.result) return false;
    if (r.type === "collective-world") {
      const p = placementSchema.safeParse(data);
      if (!p.success || r.placed.has(id) || r.placements.some(v => v.x === p.data.x && v.y === p.data.y)) return false;
      r.placements.push(p.data); r.placed.add(id); return true;
    }
    if (!Number.isInteger(data.option) || data.option! < 0 || data.option! >= r.options.length) return false;
    if (r.type === "room-mystery" && now < r.starts + 80000) return false;
    r.votes.set(id, data.option!); return true;
  }
  leave(id: string) { this.votes.delete(id); this.current?.joined.delete(id); this.current?.votes.delete(id); }
  tick(now: number): { id: string; type: ActivityType; start: number; end: number; result: string } | null {
    const r = this.current; if (!r) return null;
    if (!r.result && r.type === "crowd-control" && now >= r.starts) {
      const round = Math.min(12, Math.floor((now - r.starts) / 5000));
      if (round > r.lastRound) {
        const counts = r.options.map((_, i) => [...r.votes.values()].filter(v => v === i).length);
        const winner = counts.indexOf(Math.max(...counts));
        if (counts[winner]) {
          if (winner === 0) r.position = Math.max(0, r.position - 1);
          if (winner === 1) r.position = Math.min(5, r.position + 1);
          if (winner === 2 && r.position === 2) r.position = 3;
          if (winner === 3 && r.position === 5) r.position = 6;
        }
        r.votes.clear(); r.lastRound = round; r.round = round;
      }
    }
    if (!r.result && now >= r.ends) {
      const counts = r.options.map((_, i) => [...r.votes.values()].filter(v => v === i).length);
      const winner = counts.indexOf(Math.max(...counts));
      if (r.type === "mystery-button") { r.effect = r.effects[winner]; r.result = surprises[r.effect]; }
      else if (r.type === "room-mystery") r.result = "The answer was " + r.options[r.answer] + ". " + r.clues[2];
      else if (r.type === "crowd-control") r.result = r.position === 6 ? "Pip made it through the door!" : "Pip reached step " + r.position + " of 6.";
      else if (r.type === "collective-world") r.result = "The room placed " + r.placements.length + " objects.";
      else r.result = counts[ winner ] ? r.options[winner] + " received the most votes." : "No votes this time.";
      this.cooldownUntil = r.ends + 12000 + this.cooldownMs;
      return { id: r.id, type: r.type, start: r.starts, end: r.ends, result: r.result };
    }
    if (r.result && now >= r.ends + 12000) this.current = null;
    return null;
  }
  view(id: string, now: number): Activity | null {
    const r = this.current; if (!r) return null;
    const counts = r.options.map((_, i) => [...r.votes.values()].filter(v => v === i).length);
    const revealed = !!r.result || now >= r.starts + 80000;
    return { id:r.id, type:r.type, starts:r.starts, ends:r.ends, title:definitions[r.type].title, description:r.description, options:r.options,
      counts: r.type === "great-divide" && !r.votes.has(id) && !r.result ? counts.map(()=>0) : counts,
      selected:r.votes.get(id), joined:r.joined.has(id), result:r.result, step:r.round, position:r.position,
      placements:r.placements, effect:r.effect, clues:r.clues.slice(0, Math.max(0, Math.min(3, 1 + Math.floor((now-r.starts)/40000)))),
      revealed, votesVisible:r.type !== "great-divide" || r.votes.has(id) || !!r.result };
  }
}
