import { Pool } from "pg";
import type { Guest, Message, Placement, World } from "../lib/protocol";
import { utcDay } from "../lib/protocol";
export type Note = { id: string; guest: string; text: string; status: string; created: number };
export type Report = { id: string; reporter: string; target: string; messageId: string; reason: string; evidence: Message; created: number; status: string };
export interface Store {
  guest(id: string): Promise<Guest | null>;
  saveGuest(g: Guest): Promise<void>;
  banned(id: string): Promise<boolean>;
  ban(id: string, until: number): Promise<void>;
  visit(id: string, day: string): Promise<void>;
  addTime(id: string, day: string, seconds: number): Promise<void>;
  addNote(n: Note): Promise<void>;
  notes(status: string): Promise<Note[]>;
  reviewNote(id: string, status: string): Promise<void>;
  blocks(id: string): Promise<string[]>;
  block(id: string, target: string): Promise<void>;
  unblock(id: string, target: string): Promise<void>;
  messages(): Promise<Message[]>;
  message(m: Message): Promise<void>;
  removeMessage(id: string): Promise<void>;
  react(m: Message): Promise<void>;
  report(r: Report): Promise<void>;
  reports(): Promise<Report[]>;
  resolve(id: string): Promise<void>;
  world(day: string): Promise<World>;
  place(day: string, id: string, p: Placement): Promise<boolean>;
  archive(day: string): Promise<void>;
  gallery(): Promise<string[]>;
  result(id: string, type: string, start: number, end: number, result: string): Promise<void>;
  stats(day: string): Promise<{ visitors: number; contributions: number; activities: number; seconds: number; countries: { code: string; visitors: number }[] }>;
  prune(): Promise<void>;
  close(): Promise<void>;
}
export class MemoryStore implements Store {
  private guests = new Map<string, Guest>(); private bans = new Map<string, number>();
  private visits = new Set<string>(); private visitCountries = new Map<string,string>(); private msgs: Message[] = []; private rs: Report[] = [];
  private worlds = new Map<string, Array<Placement & { guest: string }>>(); private archives = new Set<string>();
  private results: number[] = []; private notesList: Note[] = []; private seconds = new Map<string,number>();
  async addTime(_id: string, day: string, seconds: number) { this.seconds.set(day,(this.seconds.get(day) || 0)+seconds); }
  async addNote(n: Note) { this.notesList.push(n); }
  async notes(status: string) { return this.notesList.filter(n=>n.status===status && n.created>Date.now()-7*86400000).slice(-100).reverse(); }
  async reviewNote(id: string, status: string) { const n=this.notesList.find(n=>n.id===id); if(n) n.status=status; } private blocked = new Map<string, Set<string>>();
  async blocks(id: string) { return [...(this.blocked.get(id) ?? [])]; }
  async block(id: string, target: string) { const s = this.blocked.get(id) ?? new Set<string>(); s.add(target); this.blocked.set(id,s); }
  async unblock(id: string, target: string) { this.blocked.get(id)?.delete(target); }
  async guest(id: string) { return this.guests.get(id) ?? null; }
  async saveGuest(g: Guest) { this.guests.set(g.id, { ...g }); }
  async banned(id: string) { return (this.bans.get(id) ?? 0) > Date.now(); }
  async ban(id: string, until: number) { this.bans.set(id, until); }
  async visit(id: string, day: string) { this.visits.add(day + id); const c=this.guests.get(id)?.country; if(c)this.visitCountries.set(day+id,c); else this.visitCountries.delete(day+id); }
  async messages() { return this.msgs.filter(m => m.created > Date.now() - 86400000).slice(-100); }
  async message(m: Message) { this.msgs.push(m); }
  async removeMessage(id: string) { this.msgs = this.msgs.filter(m=>m.id!==id); }
  async react(m: Message) { const i = this.msgs.findIndex(x => x.id === m.id); if (i >= 0) this.msgs[i] = structuredClone(m); }
  async report(r: Report) { this.rs.push(r); }
  async reports() { return this.rs.filter(r => r.status === "open").slice(-100).reverse(); }
  async resolve(id: string) { const r = this.rs.find(x => x.id === id); if (r) r.status = "resolved"; }
  async world(day: string) { return { date: day, placements: (this.worlds.get(day) ?? []).map(({x,y,type}) => ({x,y,type})) }; }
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
  async prune() { this.msgs = this.msgs.filter(m => m.created > Date.now() - 86400000); this.rs = this.rs.filter(r => r.created > Date.now() - 30 * 86400000); }
  async close() {}
}
export class PgStore implements Store {
  private pool: Pool;
  constructor(url: string) { this.pool = new Pool({ connectionString: url, max: 10 }); }
  async addTime(id: string, day: string, seconds: number) { await this.pool.query("UPDATE visits SET seconds=seconds+$3 WHERE guest_id=$1 AND day=$2",[id,day,seconds]); }
  async addNote(n: Note) { await this.pool.query("INSERT INTO guest_notes(id,guest_id,body,status,created_at) VALUES($1,$2,$3,$4,$5)",[n.id,n.guest,n.text,n.status,new Date(n.created)]); }
  async notes(status: string): Promise<Note[]> {
    const r=await this.pool.query("SELECT * FROM guest_notes WHERE status=$1 AND created_at>now()-interval '7 days' ORDER BY created_at DESC LIMIT 100",[status]);
    return r.rows.map(v=>({id:v.id,guest:v.guest_id,text:v.body,status:v.status,created:+v.created_at}));
  }
  async reviewNote(id: string, status: string) { await this.pool.query("UPDATE guest_notes SET status=$2 WHERE id=$1",[id,status]); }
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
  async messages(): Promise<Message[]> {
    const r = await this.pool.query("SELECT * FROM messages WHERE created_at > now()-interval '24 hours' ORDER BY created_at DESC LIMIT 100");
    return r.rows.reverse().map(v => ({id:v.id,author:v.author,text:v.body,replyTo:v.reply_to,created:+v.created_at,reactions:v.reactions}));
  }
  async message(m: Message) { await this.pool.query("INSERT INTO messages(id,guest_id,author,body,reply_to,created_at,reactions) VALUES($1,$2,$3,$4,$5,$6,$7)", [m.id,m.author.id,JSON.stringify(m.author),m.text,m.replyTo,new Date(m.created),JSON.stringify(m.reactions)]); }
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
    await this.pool.query("DELETE FROM messages WHERE created_at < now()-interval '24 hours'");
    await this.pool.query("DELETE FROM reports WHERE created_at < now()-interval '30 days'");
    await this.pool.query("DELETE FROM guest_notes WHERE created_at < now()-interval '7 days'");
  }
  async close() { await this.pool.end(); }
}
