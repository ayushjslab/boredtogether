import type { Passport } from "../lib/cafe";
import { Pool } from "pg";
import type { ChatChannel, Guest, Message, Placement, World } from "../lib/protocol";
import type { SocialStore, SocialEdge, PrivateMessage } from "../lib/social";
import { PRIVATE_RETENTION } from "../lib/social";
import { utcDay } from "../lib/protocol";
export type Feedback = { id: string; text: string; created: number };
export const FEEDBACK_RETENTION = 90 * 86400000;
export type Note = { name?:string; kind?:"book"|"notice"; chess?:boolean; id: string; guest: string; text: string; status: string; created: number };
export type Report = { id: string; reporter: string; target: string; messageId: string; reason: string; evidence: Message; created: number; status: string };
export interface Store extends SocialStore {
  passport(id:string): Promise<Passport|null>;
  savePassports(entries:[string,Passport][]): Promise<void>;
  votes(day:string): Promise<[string,number][]>;
  vote(day:string,id:string,choice:number): Promise<boolean>;
  deleteNote(id:string): Promise<void>;
  guest(id: string): Promise<Guest | null>;
  deviceKey(id:string):Promise<string|null>;
  registerDeviceKey(id:string,key:string):Promise<void>;
  saveGuest(g: Guest): Promise<void>;
  banned(id: string): Promise<boolean>;
  ban(id: string, until: number): Promise<void>;
  visit(id: string, day: string): Promise<void>;
  addTime(id: string, day: string, seconds: number): Promise<void>;
  addFeedback(f: Feedback): Promise<void>;
  feedback(): Promise<Feedback[]>;
  addNote(n: Note): Promise<void>;
  notes(status: string): Promise<Note[]>;
  reviewNote(id: string, status: string): Promise<void>;
  blocks(id: string): Promise<string[]>;
  blockedBy(id:string): Promise<string[]>;
  block(id: string, target: string): Promise<void>;
  unblock(id: string, target: string): Promise<void>;
  messages(channel?:ChatChannel): Promise<Message[]>;
  message(m: Message): Promise<void>;
  removeMessage(id: string): Promise<void>;
  react(m: Message): Promise<void>;
  report(r: Report): Promise<void>;
  reports(): Promise<Report[]>;
  resolve(id: string): Promise<void>;
  world(day: string): Promise<World>;
  worldContributors(day: string): Promise<string[]>;
  place(day: string, id: string, p: Placement): Promise<boolean>;
  archive(day: string): Promise<void>;
  gallery(): Promise<string[]>;
  result(id: string, type: string, start: number, end: number, result: string): Promise<void>;
  stats(day: string): Promise<{ visitors: number; contributions: number; activities: number; seconds: number; countries: { code: string; visitors: number }[] }>;
  prune(): Promise<void>;
  close(): Promise<void>;
}
export class MemoryStore implements Store {
  private passports=new Map<string,Passport>();
  private ballots=new Map<string,Map<string,number>>();
  async passport(id:string){return this.passports.get(id)??null;}
  async savePassports(entries:[string,Passport][]){for(const [id,p] of entries)this.passports.set(id,p);}
  async votes(day:string){return [...(this.ballots.get(day)??new Map<string,number>())];}
  async vote(day:string,id:string,choice:number){
    const votes=this.ballots.get(day)??new Map<string,number>();
    if(votes.has(id))return false;
    votes.set(id,choice);this.ballots.set(day,votes);return true;
  }
  async deleteNote(id:string){this.notesList=this.notesList.filter(n=>n.id!==id);}
  private deviceKeys=new Map<string,string>();
  async deviceKey(id:string){return this.deviceKeys.get(id)??null;}
  async registerDeviceKey(id:string,key:string){if(!this.deviceKeys.has(id))this.deviceKeys.set(id,key);}
  private keys = new Map<string,string>(); private friendships = new Map<string,SocialEdge>(); private dms = new Map<string,PrivateMessage>();
  async publicKey(id:string){return this.keys.get(id)??null;}
  async registerKey(id:string,key:string){if(!this.keys.has(id))this.keys.set(id,key);}
  async edges(id:string){return [...this.friendships.values()].filter(e=>e.a===id||e.b===id);}
  async edge(a:string,b:string){return this.friendships.get(a+":"+b)??null;}
  async addEdge(a:string,b:string,requester:string){if(!this.friendships.has(a+":"+b))this.friendships.set(a+":"+b,{a,b,requester,accepted:false});}
  async acceptEdge(a:string,b:string,recipient:string){const e=this.friendships.get(a+":"+b);if(!e||e.requester===recipient)return false;e.accepted=true;return true;}
  async deleteEdge(a:string,b:string){this.friendships.delete(a+":"+b);}
  async privateMessages(a:string,b:string){return [...this.dms.values()].filter(m=>m.created>Date.now()-PRIVATE_RETENTION&&((m.sender===a&&m.recipient===b)||(m.sender===b&&m.recipient===a))).sort((a,b)=>a.created-b.created).slice(-100);}
  async privateMessage(id:string){const m=this.dms.get(id);return m&&m.created>Date.now()-PRIVATE_RETENTION?m:null;}
  async savePrivateMessage(m:PrivateMessage){if(this.dms.has(m.id))return false;this.dms.set(m.id,m);return true;}
  private guests = new Map<string, Guest>(); private bans = new Map<string, number>();
  private visits = new Set<string>(); private visitCountries = new Map<string,string>(); private msgs: Message[] = []; private rs: Report[] = [];
  private worlds = new Map<string, Array<Placement & { guest: string }>>(); private archives = new Set<string>();
  private results: number[] = []; private notesList: Note[] = []; private seconds = new Map<string,number>();
  async addTime(_id: string, day: string, seconds: number) { this.seconds.set(day,(this.seconds.get(day) || 0)+seconds); }
  private feedbackList: Feedback[] = [];
  async addFeedback(f: Feedback) { this.feedbackList.push(f); }
  async feedback() { return this.feedbackList.filter(f=>f.created>Date.now()-FEEDBACK_RETENTION).slice(-200).reverse(); }
  async addNote(n: Note) { this.notesList.push(n); }
  async notes(status: string) { return this.notesList.filter(n=>n.status===status && n.created>Date.now()-7*86400000).slice(-100).reverse(); }
  async reviewNote(id: string, status: string) { const n=this.notesList.find(n=>n.id===id); if(n) n.status=status; } private blocked = new Map<string, Set<string>>();
  async blockedBy(id:string){return [...this.blocked].filter(([,ids])=>ids.has(id)).map(([owner])=>owner);}
  async blocks(id: string) { return [...(this.blocked.get(id) ?? [])]; }
  async block(id: string, target: string) { const s = this.blocked.get(id) ?? new Set<string>(); s.add(target); this.blocked.set(id,s); }
  async unblock(id: string, target: string) { this.blocked.get(id)?.delete(target); }
  async guest(id: string) { return this.guests.get(id) ?? null; }
  async saveGuest(g: Guest) { this.guests.set(g.id, { ...g }); }
  async banned(id: string) { return (this.bans.get(id) ?? 0) > Date.now(); }
  async ban(id: string, until: number) { this.bans.set(id, until); }
  async visit(id: string, day: string) { this.visits.add(day + id); const c=this.guests.get(id)?.country; if(c)this.visitCountries.set(day+id,c); else this.visitCountries.delete(day+id); }
  async messages(channel?:ChatChannel) { return this.msgs.filter(m => m.created > Date.now() - 86400000 && (!channel||(m.channel??"general")===channel)).slice(-100); }
  async message(m: Message) { this.msgs.push(m); }
  async removeMessage(id: string) { this.msgs = this.msgs.filter(m=>m.id!==id); }
  async react(m: Message) { const i = this.msgs.findIndex(x => x.id === m.id); if (i >= 0) this.msgs[i] = structuredClone(m); }
  async report(r: Report) { this.rs.push(r); }
  async reports() { return this.rs.filter(r => r.status === "open").slice(-100).reverse(); }
  async resolve(id: string) { const r = this.rs.find(x => x.id === id); if (r) r.status = "resolved"; }
  async world(day: string) { return { date: day, placements: (this.worlds.get(day) ?? []).map(({x,y,type}) => ({x,y,type})) }; }
  async worldContributors(day: string) { return (this.worlds.get(day) ?? []).map(v=>v.guest); }
  async place(day: string, id: string, p: Placement) {
    const a = this.worlds.get(day) ?? [];
    if (a.some(v => v.guest === id || (v.x === p.x && v.y === p.y))) return false;
    a.push({ ...p, guest: id }); this.worlds.set(day, a); return true;
  }
  async archive(day: string) { for (const d of this.worlds.keys()) if (d < day) this.archives.add(d); }
  async gallery() { return [...this.archives].sort().reverse().slice(0, 60); }
  async result(_id: string, _type: string, _start: number, end: number, _result: string) { this.results.push(end); }
  async stats(day: string) {
    const counts=new Map<string,number>();
    for(const [k,c] of this.visitCountries) if(k.startsWith(day)) counts.set(c,(counts.get(c)||0)+1);
    const countries=[...counts].filter(([,n])=>n>=5).map(([code,visitors])=>({code,visitors}));
    return { countries, visitors: [...this.visits].filter(v => v.startsWith(day)).length, contributions: (this.worlds.get(day) ?? []).length, activities: this.results.filter(t => utcDay(t) === day).length, seconds:this.seconds.get(day) || 0 }; }
  async prune() {
    for(const d of this.ballots.keys())if(d<utcDay())this.ballots.delete(d);
    this.notesList=this.notesList.filter(n=>n.created>Date.now()-(n.kind==="notice"?10800000:604800000));
    this.feedbackList=this.feedbackList.filter(f=>f.created>Date.now()-FEEDBACK_RETENTION); for(const [id,m] of this.dms)if(m.created<Date.now()-PRIVATE_RETENTION)this.dms.delete(id); this.msgs = this.msgs.filter(m => m.created > Date.now() - 86400000); this.rs = this.rs.filter(r => r.created > Date.now() - 30 * 86400000); }
  async close() {}
}
export class PgStore implements Store {
  async passport(id:string):Promise<Passport|null>{
    return (await this.pool.query("SELECT body FROM cafe_passports WHERE guest_id=$1",[id])).rows[0]?.body??null;
  }
  async savePassports(entries:[string,Passport][]){
    await this.pool.query(`INSERT INTO cafe_passports(guest_id,body)
      SELECT key::uuid,value FROM jsonb_each($1::jsonb)
      ON CONFLICT(guest_id) DO UPDATE SET body=EXCLUDED.body`,[JSON.stringify(Object.fromEntries(entries))]);
  }
  async votes(day:string):Promise<[string,number][]>{
    const result=await this.pool.query("SELECT guest_id,choice FROM cafe_votes WHERE day=$1",[day]);
    return result.rows.map(r=>[r.guest_id,r.choice]);
  }
  async vote(day:string,id:string,choice:number){
    const result=await this.pool.query("INSERT INTO cafe_votes(day,guest_id,choice) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[day,id,choice]);
    return result.rowCount===1;
  }
  async deleteNote(id:string){await this.pool.query("DELETE FROM guest_notes WHERE id=$1",[id]);}
  private pool: Pool;
  async deviceKey(id:string){return (await this.pool.query("SELECT public_key FROM device_keys WHERE guest_id=$1",[id])).rows[0]?.public_key??null;}
  async registerDeviceKey(id:string,key:string){await this.pool.query("INSERT INTO device_keys VALUES($1,$2) ON CONFLICT DO NOTHING",[id,key]);}
  async publicKey(id:string){const r=await this.pool.query("SELECT public_key FROM social_keys WHERE guest_id=$1",[id]);return r.rows[0]?.public_key??null;}
  async registerKey(id:string,key:string){await this.pool.query("INSERT INTO social_keys VALUES($1,$2) ON CONFLICT DO NOTHING",[id,key]);}
  async edges(id:string):Promise<SocialEdge[]>{return (await this.pool.query("SELECT a,b,requester,accepted FROM friendships WHERE a=$1 OR b=$1",[id])).rows;}
  async edge(a:string,b:string):Promise<SocialEdge|null>{return (await this.pool.query("SELECT a,b,requester,accepted FROM friendships WHERE a=$1 AND b=$2",[a,b])).rows[0]??null;}
  async addEdge(a:string,b:string,requester:string){await this.pool.query("INSERT INTO friendships(a,b,requester) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[a,b,requester]);}
  async acceptEdge(a:string,b:string,recipient:string){return !!(await this.pool.query("UPDATE friendships SET accepted=true WHERE a=$1 AND b=$2 AND requester<>$3",[a,b,recipient])).rowCount;}
  async deleteEdge(a:string,b:string){await this.pool.query("DELETE FROM friendships WHERE a=$1 AND b=$2",[a,b]);}
  async privateMessages(a:string,b:string):Promise<PrivateMessage[]>{return (await this.pool.query("SELECT body FROM private_messages WHERE ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)) AND created>$3 ORDER BY created DESC LIMIT 100",[a,b,Date.now()-PRIVATE_RETENTION])).rows.reverse().map(r=>r.body);}
  async privateMessage(id:string):Promise<PrivateMessage|null>{return (await this.pool.query("SELECT body FROM private_messages WHERE id=$1 AND created>$2",[id,Date.now()-PRIVATE_RETENTION])).rows[0]?.body??null;}
  async savePrivateMessage(m:PrivateMessage){return !!(await this.pool.query("INSERT INTO private_messages VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",[m.id,m.sender,m.recipient,m.created,JSON.stringify(m)])).rowCount;}

  constructor(url: string) { this.pool = new Pool({ connectionString: url, max: 10 }); }
  async addTime(id: string, day: string, seconds: number) { await this.pool.query("UPDATE visits SET seconds=seconds+$3 WHERE guest_id=$1 AND day=$2",[id,day,seconds]); }
  async addFeedback(f: Feedback) { await this.pool.query("INSERT INTO feedback(id,body,created_at) VALUES($1,$2,$3)",[f.id,f.text,new Date(f.created)]); }
  async feedback(): Promise<Feedback[]> { const r=await this.pool.query("SELECT id,body,created_at FROM feedback WHERE created_at > now()-interval '90 days' ORDER BY created_at DESC LIMIT 200");return r.rows.map(v=>({id:v.id,text:v.body,created:+v.created_at})); }
  async addNote(n: Note) { await this.pool.query("INSERT INTO guest_notes(id,guest_id,body,status,created_at,author_name,kind,chess) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[n.id,n.guest,n.text,n.status,new Date(n.created),n.name,n.kind,!!n.chess]); }
  async notes(status: string): Promise<Note[]> {
    const r=await this.pool.query("SELECT * FROM guest_notes WHERE status=$1 AND created_at>now()-interval '7 days' ORDER BY created_at DESC LIMIT 100",[status]);
    return r.rows.map(v=>({id:v.id,guest:v.guest_id,text:v.body,name:v.author_name,kind:v.kind,chess:v.chess,status:v.status,created:+v.created_at}));
  }
  async reviewNote(id: string, status: string) { await this.pool.query("UPDATE guest_notes SET status=$2 WHERE id=$1",[id,status]); }
  async blockedBy(id:string):Promise<string[]>{
    const result=await this.pool.query("SELECT guest_id FROM blocks WHERE target_id=$1",[id]);
    return result.rows.map(row=>row.guest_id);
  }
  async blocks(id: string): Promise<string[]> { const r = await this.pool.query("SELECT target_id FROM blocks WHERE guest_id=$1", [id]); return r.rows.map(v=>v.target_id); }
  async block(id: string, target: string) { await this.pool.query("INSERT INTO blocks(guest_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [id,target]); }
  async unblock(id: string, target: string) { await this.pool.query("DELETE FROM blocks WHERE guest_id=$1 AND target_id=$2", [id,target]); }
  async check() { await this.pool.query("SELECT 1 FROM guests LIMIT 1"); }
  async guest(id: string): Promise<Guest | null> {
    const r = await this.pool.query("SELECT id,name,avatar,mood,country FROM guests WHERE id=$1", [id]); return r.rows[0] ?? null;
  }
  async saveGuest(g: Guest) { await this.pool.query("INSERT INTO guests(id,name,avatar,mood,country) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,avatar=EXCLUDED.avatar,mood=EXCLUDED.mood,country=EXCLUDED.country,last_seen=now()", [g.id,g.name,g.avatar,g.mood,g.country || null]); }
  async banned(id: string) { const r = await this.pool.query("SELECT banned_until > now() AS banned FROM guests WHERE id=$1", [id]); return !!r.rows[0]?.banned; }
  async ban(id: string, until: number) { await this.pool.query("UPDATE guests SET banned_until=$2 WHERE id=$1", [id,new Date(until)]); }
  async visit(id: string, day: string) { await this.pool.query("INSERT INTO visits(guest_id,day,country) SELECT id,$2,country FROM guests WHERE id=$1 ON CONFLICT(guest_id,day) DO UPDATE SET country=EXCLUDED.country", [id,day]); }
  async messages(channel?:ChatChannel): Promise<Message[]> {
    const r = await this.pool.query("SELECT * FROM messages WHERE created_at > now()-interval '24 hours' AND ($1::text IS NULL OR channel=$1) ORDER BY created_at DESC LIMIT 100",[channel??null]);
    return r.rows.reverse().map(v => ({id:v.id,author:v.author,text:v.body,replyTo:v.reply_to,created:+v.created_at,reactions:v.reactions,mentions:v.mentions??[],channel:v.channel??"general"}));
  }
  async message(m: Message) { await this.pool.query("INSERT INTO messages(id,guest_id,author,body,reply_to,created_at,reactions,mentions,channel) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)", [m.id,m.author.id,JSON.stringify(m.author),m.text,m.replyTo,new Date(m.created),JSON.stringify(m.reactions),JSON.stringify(m.mentions??[]),m.channel??"general"]); }
  async removeMessage(id: string) { await this.pool.query("DELETE FROM messages WHERE id=$1", [id]); }
  async react(m: Message) { await this.pool.query("UPDATE messages SET reactions=$2 WHERE id=$1", [m.id,JSON.stringify(m.reactions)]); }
  async report(r: Report) { await this.pool.query("INSERT INTO reports(id,reporter_id,message_id,target_id,reason,evidence) VALUES($1,$2,$3,$4,$5,$6)", [r.id,r.reporter,r.messageId,r.target,r.reason,JSON.stringify(r.evidence)]); }
  async reports(): Promise<Report[]> {
    const r = await this.pool.query("SELECT * FROM reports WHERE status='open' ORDER BY created_at DESC LIMIT 100");
    return r.rows.map(v=>({id:v.id,reporter:v.reporter_id,target:v.target_id,messageId:v.message_id,reason:v.reason,evidence:v.evidence,created:+v.created_at,status:v.status}));
  }
  async resolve(id: string) { await this.pool.query("UPDATE reports SET status='resolved' WHERE id=$1", [id]); }
  async world(day: string): Promise<World> {
    const r = await this.pool.query("SELECT x,y,type FROM world_objects WHERE day=$1 ORDER BY y,x", [day]);
    return { date: day, placements: r.rows as Placement[] };
  }
  async worldContributors(day: string): Promise<string[]> { return (await this.pool.query("SELECT guest_id FROM world_objects WHERE day=$1",[day])).rows.map(v=>v.guest_id); }
  async place(day: string, id: string, p: Placement) {
    await this.pool.query("INSERT INTO world_days(day) VALUES($1) ON CONFLICT DO NOTHING", [day]);
    const r = await this.pool.query("INSERT INTO world_objects(day,guest_id,x,y,type) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING x", [day,id,p.x,p.y,p.type]);
    return !!r.rowCount;
  }
  async archive(day: string) { await this.pool.query("UPDATE world_days SET archived=true WHERE NOT archived AND day < $1", [day]); }
  async gallery(): Promise<string[]> { const r = await this.pool.query("SELECT day::text AS day FROM world_days WHERE archived ORDER BY day DESC LIMIT 60"); return r.rows.map(v=>v.day); }
  async result(id: string, type: string, start: number, end: number, result: string) { await this.pool.query("INSERT INTO activity_results VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [id,type,new Date(start),new Date(end),result]); }
  async stats(day: string) {
    const start = Date.parse(day + "T00:00:00Z");
    const end = start + 86_400_000;
    // A single statement keeps every counter on the same database snapshot.
    const { rows: [row] } = await this.pool.query<{
      visitors: string; seconds: string; contributions: string; activities: string;
      countries: { code: string; visitors: number }[];
    }>(`
      WITH daily AS (
        SELECT country, count(*) AS visitors, sum(seconds) AS seconds
        FROM visits WHERE day = $1 GROUP BY country
      )
      SELECT coalesce(sum(visitors), 0) AS visitors, coalesce(sum(seconds), 0) AS seconds,
        coalesce(json_agg(json_build_object('code', country, 'visitors', visitors)
          ORDER BY visitors DESC, country) FILTER (WHERE country <> '' AND visitors >= 5), '[]') AS countries,
        (SELECT count(*) FROM world_objects WHERE day = $1) AS contributions,
        (SELECT count(*) FROM activity_results WHERE ended_at >= $2 AND ended_at < $3) AS activities
      FROM daily
    `, [day, new Date(start), new Date(end)]);
    return {
      countries: row.countries, visitors: Number(row.visitors), contributions: Number(row.contributions),
      activities: Number(row.activities), seconds: Number(row.seconds)
    };
  }
  async prune() {
    await this.pool.query("DELETE FROM feedback WHERE created_at < now()-interval '90 days'");
    await this.pool.query("DELETE FROM private_messages WHERE created<$1",[Date.now()-PRIVATE_RETENTION]);
    await this.pool.query("DELETE FROM messages WHERE created_at < now()-interval '24 hours'");
    await this.pool.query("DELETE FROM reports WHERE created_at < now()-interval '30 days'");
    await this.pool.query("DELETE FROM cafe_votes WHERE day<$1",[utcDay()]);
    await this.pool.query("DELETE FROM guest_notes WHERE created_at < now()-interval '7 days' OR (kind='notice' AND created_at < now()-interval '3 hours')");
  }
  async close() { await this.pool.end(); }
}
