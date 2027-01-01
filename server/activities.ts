import { randomUUID, randomInt } from "node:crypto";
import type { Activity, ActivityType, Placement } from "../lib/protocol";
import { threshold } from "../lib/protocol";
import { crowdLevels, crowdMove, type CrowdState } from "../lib/crowd";
import { createMiniGame, miniAction, miniTick, miniView, miniResult, miniLeave, type MiniGame } from "./mini-games";
import { placementSchema } from "../lib/validation";

type Definition = { title: string; description: string; duration: number; min: number; options: string[] };
export const definitions: Record<ActivityType, Definition> = {
  "mystery-button": { title: "The Mystery Button", description: "Pick a button. The room gets whatever is behind it.", duration: 35000, min: 2, options: ["Amber", "Indigo", "Mint"] },
  "crowd-control": { title: "Crowd Control", description: "Guide Pip over the crate, collect the key and open the gate. One room vote every five seconds.", duration: 75000, min: 2, options: ["Left", "Right", "Jump", "Interact"] },
  "collective-world": { title: "Collective World", description: "Build a miniature world together. Place three pieces each and save the finished artwork.", duration: 90000, min: 2, options: [] },
  "room-mystery": { title: "Room vs Mystery", description: "", duration: 120000, min: 2, options: [] },
  "great-divide": { title: "The Great Divide", description: "", duration: 45000, min: 2, options: [] },
  "memory-garden": { title: "Memory Garden", description: "Turn over two cards at a time. Find all six matching pairs together.", duration: 75000, min: 2, options: [] },
  "signal-hunt": { title: "Firefly Hunt", description: "Follow the warm and cold signals to rescue three hidden fireflies before the room runs out of searches.", duration: 90000, min: 2, options: [] },
  "cafe-quiz": { title: "Café Brainbreak", description: "Five quick puzzles. Vote for an answer; the room earns a point for each correct majority.", duration: 75000, min: 2, options: [] }
};
const mysteries = [
  { description: "A ceramic moon vanished from the café shelf overnight. Who moved it?", options: ["The cleaner", "The baker", "The owner"], answer: 1, clues: ["There was flour on the empty shelf.", "The cleaner left before the last batch went in.", "The moon is now serving as a weight on a pastry press."] },
  { description: "The rooftop clock stopped at noon every day. Why?", options: ["A loose battery", "A shadow sensor", "A mischievous cat"], answer: 1, clues: ["The clock worked at night.", "At noon a sign casts a square shadow over its sensor.", "Moving the sign made the clock run again."] },
  { description: "A paper boat appeared in the fountain each morning. Who sent it?", options: ["The librarian", "The gardener", "The fountain pump"], answer: 0, clues: ["Each boat was folded from old bookmarks.", "The library opens before the garden gate.", "A note inside one boat mentioned the return desk."] },
  {description:"Every night, the café bell rings even though nobody enters. What causes it?",options:["A draft","A timer","A cat"],answer:0,clues:["It only happens when the back window is open.","The door never moves, but a ribbon near the bell does.","Closing the window stops the ringing."]},
  {description:"The café's purple flowers turned blue overnight. What changed?",options:["New paint","The soil","The flowers were replaced"],answer:1,clues:["The pots were never moved.","A gardener added a new mineral mixture.","Only the flowers in treated pots changed colour."]},
  {description:"A handwritten letter appeared inside a sealed book. How?",options:["A secret compartment","It was printed inside","It slipped in through the spine"],answer:0,clues:["The letter is on different paper from the pages.","The cover is unusually thick.","A loose corner reveals a small pocket."]},
  {description:"The garden lanterns all went out except one. Why?",options:["It uses solar power","It has a different bulb","Someone forgot to switch it off"],answer:0,clues:["The main power was cut for repairs.","All the lanterns look alike except one has a panel on top.","The remaining lantern was in sunlight all afternoon."]}
];
const divides = [
  ["Understand every language or master every instrument?", "Every language", "Every instrument"],
  ["Live in a floating city or an underground city?", "Floating city", "Underground city"],
  ["A week without music or without movies?", "No music", "No movies"],
  ["Explore the deep ocean or the far side of the moon?", "Deep ocean", "Far side of the moon"],
  ["Pause time or rewind ten seconds?", "Pause time", "Rewind ten seconds"],
  ["Would you rather be able to talk to animals or plants?","Animals","Plants"],
  ["An unlimited train pass or an unlimited museum pass?","Train pass","Museum pass"],
  ["Your perfect café: rainy nights or sunny mornings?","Rainy nights","Sunny mornings"],
  ["Would you live inside your favourite book or favourite game?","Book","Game"],
  ["Always find the perfect song or always find the perfect meal?","Perfect song","Perfect meal"],
  ["A tiny home with a huge garden or a huge home with a tiny garden?","Huge garden","Huge home"],
  ["Explore a forgotten city or discover a new island?","Forgotten city","New island"],
  ["Would you rather be great at storytelling or making people laugh?","Storytelling","Making people laugh"],
  ["Unlimited free books or unlimited free coffee?","Books","Coffee"]
];
const surprises = ["A shower of tiny stars drifts across the lounge.", "A sleepy moon lights up the café window.", "A flock of imaginary paper birds visits the roof.", "The café turns mint green for a moment.", "A tiny creature leaves a trail of sparkles.", "Golden lanterns float through the café.", "A little rain shower visits the windows.", "A swarm of fireflies lights up the room."];
type Run = { id: string; type: ActivityType; starts: number; ends: number; description: string; options: string[]; clues: string[]; answer: number; joined: Set<string>; votes: Map<string, number>; placements: Placement[]; placed: Map<string,number>; crowd: CrowdState; round: number; result?: string; lastRound: number; solo: boolean; effects: number[]; effect?: number; mini?: MiniGame };
export class ActivityEngine {
  current: Run | null = null;
  cooldownUntil = 0;
  private votes = new Map<string, number>();
  private index = 0;
  private preferences = new Map<string,ActivityType>();
  private mysteryBag: number[] = [];
  private divideBag: number[] = [];
  private levelBag: number[] = [];
  private draw(bag:number[],length:number) { if(!bag.length) bag.push(...Array.from({length},(_,i)=>i)); return bag.splice(randomInt(bag.length),1)[0]; }
  constructor(private cooldownMs = 30000, private voteTtl = 60000) {}
  prune(active: Set<string>, now: number) {
    for (const [id, t] of this.votes) if (!active.has(id) || now - t > this.voteTtl) {this.votes.delete(id);this.preferences.delete(id);}
  }
  reconcile(active: Set<string>, now: number) {
    this.prune(active, now);
    if (!this.current && active.size >= 2 && now >= this.cooldownUntil && this.votes.size >= threshold(active.size)) this.start(this.preferredGame(), now);
  }
  voting(id: string) { return this.votes.has(id); }
  voteCount() { return this.votes.size; }
  toggle(id: string, active: Set<string>, required: number, now: number) {
    this.prune(active, now);
    if (!active.has(id) || this.current || now < this.cooldownUntil || active.size < 2) return false;
    if (this.votes.has(id)) { this.votes.delete(id);this.preferences.delete(id); return true; }
    this.votes.set(id, now);
    if (this.votes.size >= required) this.start(this.preferredGame(), now);
    return true;
  }
  preference(id:string){return this.preferences.get(id);}
  preferenceCounts(){const counts:Partial<Record<ActivityType,number>>={};for(const t of this.preferences.values())counts[t]=(counts[t]??0)+1;return counts;}
  private preferredGame():ActivityType|undefined {
    const counts=this.preferenceCounts(),entries=Object.entries(counts) as [ActivityType,number][];
    const max=Math.max(0,...entries.map(e=>e[1])),leaders=entries.filter(e=>e[1]===max);
    return leaders.length?leaders[randomInt(leaders.length)][0]:undefined;
  }
  choose(id:string,type:ActivityType,active:Set<string>,required:number,now:number){
    this.prune(active,now);
    if(!Object.hasOwn(definitions,type)||!active.has(id)||this.current||now<this.cooldownUntil||active.size<2)return false;
    if(this.preferences.get(id)===type){this.preferences.delete(id);this.votes.delete(id);return true;}
    this.preferences.set(id,type);this.votes.set(id,now);
    if(this.votes.size>=required)this.start(this.preferredGame(),now);
    return true;
  }
  start(type: ActivityType | undefined, now: number, solo = false) {
    if (this.current || now < this.cooldownUntil) return false;
    const types = Object.keys(definitions) as ActivityType[];
    const t = type ?? types[this.index++ % types.length];
    const d = definitions[t]; if(!d)return false; let description = d.description, options = [...d.options], clues: string[] = [], answer = -1;
    if (t === "room-mystery") {
      const m = mysteries[this.draw(this.mysteryBag,mysteries.length)]; description = m.description; options = m.options; clues = m.clues; answer = m.answer;
    }
    if (t === "great-divide") {
      const q = divides[this.draw(this.divideBag,divides.length)]; description = q[0]; options = q.slice(1);
    }
    const starts = now + 3000;
    const effectBag=surprises.map((_,i)=>i);
    this.current = { id: randomUUID(), type: t, starts, ends: starts + d.duration, description:solo&&t==="collective-world"?"Build your own miniature world with eight pieces.":description, options, clues, answer, joined: new Set(), votes: new Map(), placements: [], placed: new Map(), crowd: {level:t==="crowd-control"?this.draw(this.levelBag,crowdLevels.length):0,position:0,key:false,escaped:false,feedback:"Ready to explore."}, round: 0, lastRound: 0, solo, effects: Array.from({length:3},()=>effectBag.splice(randomInt(effectBag.length),1)[0]) };
    if(t==="memory-garden"||t==="signal-hunt"||t==="cafe-quiz")this.current.mini=createMiniGame(t,starts);
    this.votes.clear();this.preferences.clear(); return true;
  }
  join(id: string) {
    if (!this.current || this.current.result) return false;
    this.current.joined.add(id); return true;
  }
  action(id: string, data: { option?: number; activityId?: string; round?: number; x?: number; y?: number; type?: Placement["type"] }, now: number) {
    const r = this.current;
    if (!r || !r.joined.has(id) || now < r.starts || now >= r.ends || r.result) return false;
    if(data.activityId&&data.activityId!==r.id)return false;
    if(r.mini){
      if(data.activityId!==r.id||!Number.isInteger(data.option))return false;
      const ok=miniAction(r.mini,id,data.option!,data.round,now);
      if(ok&&miniTick(r.mini,now))r.ends=now;
      return ok;
    }
    if (r.type === "collective-world") {
      const p = placementSchema.safeParse(data);
      if (!p.success || (r.placed.get(id)??0) >= (r.solo?8:3) || r.placements.some(v => v.x === p.data.x && v.y === p.data.y)) return false;
      r.placements.push(p.data); r.placed.set(id,(r.placed.get(id)??0)+1); if(r.placements.length===60) r.ends=now; return true;
    }
    if (!Number.isInteger(data.option) || data.option! < 0 || data.option! >= r.options.length) return false;
    if (r.type === "room-mystery" && now < r.starts + 80000) return false;
    if(r.type==="crowd-control") {
      this.advanceCrowd(r,now);
      if(r.crowd.escaped||now>=r.ends) return false;
    }
    r.votes.set(id, data.option!); return true;
  }
  leave(id: string) { this.votes.delete(id);this.preferences.delete(id); this.current?.joined.delete(id); this.current?.votes.delete(id);if(this.current?.mini)miniLeave(this.current.mini,id); }
  private advanceCrowd(r:Run,now:number) {
    const round=Math.min(15,Math.floor((now-r.starts)/5000));
    if(round<=r.lastRound||r.crowd.escaped)return;
    const counts=r.options.map((_,i)=>[...r.votes.values()].filter(v=>v===i).length);
    const max=Math.max(...counts),leaders=counts.flatMap((n,i)=>n===max?[i]:[]);
    if(max>0) r.crowd=crowdMove(r.crowd,leaders[randomInt(leaders.length)]);
    else r.crowd={...r.crowd,feedback:"No votes this round. Pip waited."};
    r.votes.clear();r.lastRound=round;r.round=round;
    if(r.crowd.escaped)r.ends=Math.min(r.ends,now);
  }
  tick(now: number): { id: string; type: ActivityType; start: number; end: number; result: string } | null {
    const r = this.current; if (!r) return null;
    if (!r.result && r.type === "crowd-control") this.advanceCrowd(r,now);
    if(!r.result&&r.mini&&now>=r.starts&&miniTick(r.mini,now))r.ends=Math.min(r.ends,now);
    if (!r.result && now >= r.ends) {
      const counts = r.options.map((_, i) => [...r.votes.values()].filter(v => v === i).length);
      const max = Math.max(0,...counts), leaders = counts.flatMap((n,i)=>n===max&&n>0?[i]:[]), winner = leaders.length?leaders[randomInt(leaders.length)]:-1;
      if(r.mini)r.result=miniResult(r.mini);
      else if (r.type === "mystery-button") { if(winner<0)r.result="Nobody pressed a button. The room stays a mystery."; else {r.effect = r.effects[winner]; r.result = r.options[winner]+" won! "+surprises[r.effect];} }
      else if (r.type === "room-mystery") r.result = "The answer was " + r.options[r.answer] + ". " + r.clues[2]+" "+(r.votes.size?counts[r.answer]+" of "+r.votes.size+" detectives guessed correctly.":"No guesses were submitted.");
      else if (r.type === "crowd-control") r.result = r.crowd.escaped ? "Pip escaped! The room unlocked the gate together." : r.crowd.key ? "The key was found, but Pip didn’t reach the gate in time." : "Pip is still inside. Try finding the key next time.";
      else if (r.type === "collective-world") r.result = "The room placed " + r.placements.length + " objects.";
      else r.result = winner<0 ? "No votes this time." : leaders.length>1 ? "Perfectly divided: "+max+" votes on each side." : r.options[winner]+" won with "+Math.round(max/r.votes.size*100)+"% of "+r.votes.size+" votes.";
      this.cooldownUntil = r.ends + (r.type==="collective-world"?30000:12000) + this.cooldownMs;
      return { id: r.id, type: r.type, start: r.starts, end: r.ends, result: r.result };
    }
    if (r.result && now >= r.ends + (r.type==="collective-world"?30000:12000)) this.current = null;
    return null;
  }
  view(id: string, now: number): Activity | null {
    const r = this.current; if (!r) return null;
    const counts = r.options.map((_, i) => [...r.votes.values()].filter(v => v === i).length);
    const revealed = !!r.result || now >= r.starts + 80000;
    return { id:r.id, type:r.type, starts:r.starts, ends:r.ends, title:definitions[r.type].title, description:r.description, options:r.options,
      counts: r.type === "great-divide" && !r.votes.has(id) && !r.result ? counts.map(()=>0) : counts,
      selected:r.votes.get(id), joined:r.joined.has(id), result:r.result, step:r.round, position:r.crowd.position, crowd:{level:r.crowd.level,key:r.crowd.key,escaped:r.crowd.escaped,feedback:r.crowd.feedback,roundEnds:r.starts+(r.lastRound+1)*5000}, placementsRemaining:Math.max(0,(r.solo?8:3)-(r.placed.get(id)??0)),
      placements:r.placements, effect:r.effect, clues:r.clues.slice(0, Math.max(0, Math.min(3, 1 + Math.floor((now-r.starts)/40000)))),
      revealed, participants:r.joined.size, mini:r.mini?miniView(r.mini,id):undefined, votesVisible:r.type !== "great-divide" || r.votes.has(id) || !!r.result };
  }
}
