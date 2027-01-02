import type {Passport} from "../lib/cafe";
import type { SqlStorage } from "@cloudflare/workers-types";
import type { ChatChannel, Guest, Message, Placement, World } from "../lib/protocol";
import { PRIVATE_RETENTION, type SocialEdge, type PrivateMessage } from "../lib/social";
import type { Store, Report, Note, Feedback } from "../server/store";

export class SqliteStore implements Store {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS guests (id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT NOT NULL, mood TEXT NOT NULL, country TEXT, banned_until INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS cafe_passports (guest_id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS cafe_votes (day TEXT, guest_id TEXT, choice INTEGER NOT NULL CHECK(choice IN (0,1)), PRIMARY KEY(day,guest_id));
    CREATE TABLE IF NOT EXISTS visits (guest_id TEXT NOT NULL, day TEXT NOT NULL, country TEXT, seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(guest_id,day));
    CREATE TABLE IF NOT EXISTS blocks (guest_id TEXT NOT NULL, target_id TEXT NOT NULL, PRIMARY KEY(guest_id,target_id));
    CREATE INDEX IF NOT EXISTS blocks_target ON blocks(target_id);
    CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, created INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS visits_day_country ON visits(day,country);
    CREATE INDEX IF NOT EXISTS messages_created ON messages(created);
    CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, created INTEGER NOT NULL, text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 500));
    CREATE INDEX IF NOT EXISTS feedback_created ON feedback(created);
    CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, status TEXT NOT NULL, created INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS notes_created ON notes(created);
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, status TEXT NOT NULL, created INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS reports_created ON reports(created);
    CREATE TABLE IF NOT EXISTS worlds (day TEXT NOT NULL, guest_id TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY(day,x,y), UNIQUE(day,guest_id));
    CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, type TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, result TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS results_end ON results(end);
    CREATE TABLE IF NOT EXISTS device_keys (guest_id TEXT PRIMARY KEY, public_key TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS social_keys (guest_id TEXT PRIMARY KEY, public_key TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS friendships (a TEXT NOT NULL,b TEXT NOT NULL,requester TEXT NOT NULL,accepted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(a,b));
    CREATE INDEX IF NOT EXISTS friendships_b ON friendships(b);
    CREATE TABLE IF NOT EXISTS private_messages (id TEXT PRIMARY KEY,sender TEXT NOT NULL,recipient TEXT NOT NULL,created INTEGER NOT NULL,body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS private_messages_pair ON private_messages(sender,recipient,created);
    CREATE INDEX IF NOT EXISTS private_messages_created ON private_messages(created);`);
    const columns=sql.exec("PRAGMA table_info(messages)").toArray() as unknown as {name:string}[];
    if(!columns.some(c=>c.name==="channel"))sql.exec("ALTER TABLE messages ADD COLUMN channel TEXT NOT NULL DEFAULT 'general'");
    sql.exec("CREATE INDEX IF NOT EXISTS messages_channel_created ON messages(channel,created)");
  }
  private records<T>(query: string,...args: (string|number|null)[]): T[] {
    return this.sql.exec(query,...args).toArray() as unknown as T[];
  }
  private rows<T>(query:string,...args:(string|number|null)[]):T[] {
    return this.records<{body:string}>(query,...args).map(r=>JSON.parse(r.body) as T);
  }
  async deviceKey(id:string){return this.records<{public_key:string}>("SELECT public_key FROM device_keys WHERE guest_id=?",id)[0]?.public_key??null;}
  async registerDeviceKey(id:string,key:string){this.sql.exec("INSERT OR IGNORE INTO device_keys VALUES(?,?)",id,key);}
  async publicKey(id:string){return this.records<{public_key:string}>("SELECT public_key FROM social_keys WHERE guest_id=?",id)[0]?.public_key??null;}
  async registerKey(id:string,key:string){this.sql.exec("INSERT OR IGNORE INTO social_keys VALUES(?,?)",id,key);}
  async edges(id:string):Promise<SocialEdge[]>{return this.records<SocialEdge>("SELECT * FROM friendships WHERE a=? OR b=?",id,id).map(e=>({...e,accepted:!!e.accepted}));}
  async edge(a:string,b:string):Promise<SocialEdge|null>{const e=this.records<SocialEdge>("SELECT * FROM friendships WHERE a=? AND b=?",a,b)[0];return e?{...e,accepted:!!e.accepted}:null;}
  async addEdge(a:string,b:string,requester:string){this.sql.exec("INSERT OR IGNORE INTO friendships(a,b,requester) VALUES(?,?,?)",a,b,requester);}
  async acceptEdge(a:string,b:string,recipient:string){return !!this.records("UPDATE friendships SET accepted=1 WHERE a=? AND b=? AND requester<>? RETURNING a",a,b,recipient).length;}
  async deleteEdge(a:string,b:string){this.sql.exec("DELETE FROM friendships WHERE a=? AND b=?",a,b);}
  async privateMessages(a:string,b:string){return this.rows<PrivateMessage>("SELECT body FROM private_messages WHERE ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) AND created>? ORDER BY created DESC LIMIT 100",a,b,b,a,Date.now()-PRIVATE_RETENTION).reverse();}
  async privateMessage(id:string){return this.rows<PrivateMessage>("SELECT body FROM private_messages WHERE id=? AND created>?",id,Date.now()-PRIVATE_RETENTION)[0]??null;}
  async savePrivateMessage(m:PrivateMessage){return !!this.records("INSERT OR IGNORE INTO private_messages VALUES(?,?,?,?,?) RETURNING id",m.id,m.sender,m.recipient,m.created,JSON.stringify(m)).length;}
  async guest(id:string) { return this.records<Guest>("SELECT id,name,avatar,mood,country FROM guests WHERE id=?",id)[0] ?? null; }
  async saveGuest(g:Guest) { this.sql.exec("INSERT INTO guests(id,name,avatar,mood,country) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,avatar=excluded.avatar,mood=excluded.mood,country=excluded.country",g.id,g.name,g.avatar,g.mood,g.country || null); }
  async banned(id:string) { return !!this.records<{banned:number}>("SELECT banned_until>? AS banned FROM guests WHERE id=?",Date.now(),id)[0]?.banned; }
  async ban(id:string,until:number) { this.sql.exec("UPDATE guests SET banned_until=? WHERE id=?",until,id); }
  async visit(id:string,day:string) { this.sql.exec("INSERT INTO visits(guest_id,day,country) SELECT id,?,country FROM guests WHERE id=? ON CONFLICT(guest_id,day) DO UPDATE SET country=excluded.country",day,id); }
  async addTime(id:string,day:string,seconds:number) { this.sql.exec("UPDATE visits SET seconds=seconds+? WHERE guest_id=? AND day=?",seconds,id,day); }
  async block(id:string,target:string) { this.sql.exec("INSERT OR IGNORE INTO blocks VALUES(?,?)",id,target); }
  async unblock(id:string,target:string) { this.sql.exec("DELETE FROM blocks WHERE guest_id=? AND target_id=?",id,target); }
  async blockedBy(id:string) {
    return this.records<{guest_id:string}>("SELECT guest_id FROM blocks WHERE target_id=?",id).map(r=>r.guest_id);
  }
  async blocks(id:string) { return this.records<{target_id:string}>("SELECT target_id FROM blocks WHERE guest_id=?",id).map(r=>r.target_id); }
  async messages(channel?:ChatChannel) { return this.rows<Message>("SELECT body FROM messages WHERE created>? AND (? IS NULL OR channel=?) ORDER BY created DESC LIMIT 100",Date.now()-86400000,channel??null,channel??null).reverse(); }
  async message(m:Message) { this.sql.exec("INSERT INTO messages(id,created,body,channel) VALUES(?,?,?,?)",m.id,m.created,JSON.stringify(m),m.channel??"general"); }
  async removeMessage(id:string) { this.sql.exec("DELETE FROM messages WHERE id=?",id); }
  async react(m:Message) { this.sql.exec("UPDATE messages SET body=? WHERE id=?",JSON.stringify(m),m.id); }
  async addFeedback(f:Feedback) { this.sql.exec("INSERT INTO feedback VALUES(?,?,?)",f.id,f.created,f.text); }
  async feedback() { return this.records<Feedback>("SELECT id,created,text FROM feedback WHERE created>? ORDER BY created DESC LIMIT 200",Date.now()-90*86400000); }
  async passport(id:string){return this.rows<Passport>("SELECT body FROM cafe_passports WHERE guest_id=?",id)[0]??null;}
  async savePassports(entries:[string,Passport][]){
    if(!entries.length)return;
    this.sql.exec("INSERT OR REPLACE INTO cafe_passports(guest_id,body) VALUES "+entries.map(()=>"(?,?)").join(","),
      ...entries.flatMap(([id,p])=>[id,JSON.stringify(p)]));
  }
  async votes(day:string):Promise<[string,number][]>{
    return this.records<{guest_id:string;choice:number}>("SELECT guest_id,choice FROM cafe_votes WHERE day=?",day).map(r=>[r.guest_id,r.choice]);
  }
  async vote(day:string,id:string,choice:number){
    return !!this.records("INSERT OR IGNORE INTO cafe_votes VALUES(?,?,?) RETURNING guest_id",day,id,choice).length;
  }
  async deleteNote(id:string){this.sql.exec("DELETE FROM notes WHERE id=?",id);}
  async addNote(n:Note) { this.sql.exec("INSERT INTO notes VALUES(?,?,?,?)",n.id,n.status,n.created,JSON.stringify(n)); }
  async notes(status:string) { return this.rows<Note>("SELECT body FROM notes WHERE status=? AND created>? ORDER BY created DESC LIMIT 100",status,Date.now()-7*86400000).map(n=>({...n,status})); }
  async reviewNote(id:string,status:string) { this.sql.exec("UPDATE notes SET status=? WHERE id=?",status,id); }
  async report(r:Report) { this.sql.exec("INSERT INTO reports VALUES(?,?,?,?)",r.id,r.status,r.created,JSON.stringify(r)); }
  async reports() { return this.rows<Report>("SELECT body FROM reports WHERE status='open' AND created>? ORDER BY created DESC LIMIT 100",Date.now()-30*86400000); }
  async resolve(id:string) { this.sql.exec("UPDATE reports SET status='resolved' WHERE id=?",id); }
  async world(day:string):Promise<World> { return {date:day,placements:this.records<Placement>("SELECT x,y,type FROM worlds WHERE day=? ORDER BY y,x",day)}; }
  async worldContributors(day:string):Promise<string[]> { return this.records<{guest_id:string}>("SELECT guest_id FROM worlds WHERE day=?",day).map(v=>v.guest_id); }
  async place(day:string,id:string,p:Placement) { return this.records<{x:number}>("INSERT OR IGNORE INTO worlds(day,guest_id,x,y,type) VALUES(?,?,?,?,?) RETURNING x",day,id,p.x,p.y,p.type).length>0; }
  async archive(_day:string) { /* Prior UTC dates are immutable archives, with no copy required. */ }
  async gallery() { return this.records<{day:string}>("SELECT DISTINCT day FROM worlds WHERE day<? ORDER BY day DESC LIMIT 60",new Date().toISOString().slice(0,10)).map(v=>v.day); }
  async result(id:string,type:string,start:number,end:number,result:string) { this.sql.exec("INSERT OR IGNORE INTO results VALUES(?,?,?,?,?)",id,type,start,end,result); }
  async stats(day:string) {
    const start=Date.parse(day+"T00:00:00Z");
    const v=this.records<{visitors:number;seconds:number}>("SELECT count(*) AS visitors,coalesce(sum(seconds),0) AS seconds FROM visits WHERE day=?",day)[0];
    const contributions=this.records<{n:number}>("SELECT count(*) AS n FROM worlds WHERE day=?",day)[0].n;
    const activities=this.records<{n:number}>("SELECT count(*) AS n FROM results WHERE end>=? AND end<?",start,start+86400000)[0].n;
    const countries=this.records<{code:string;visitors:number}>("SELECT country AS code,count(*) AS visitors FROM visits WHERE day=? AND country IS NOT NULL AND country<>'' GROUP BY country HAVING count(*)>=5 ORDER BY visitors DESC",day);
    return {...v,contributions,activities,countries};
  }
  async prune() {
    const now=Date.now();
    this.sql.exec("DELETE FROM private_messages WHERE created<?",now-PRIVATE_RETENTION);
    this.sql.exec("DELETE FROM messages WHERE created<?",now-86400000);
    this.sql.exec("DELETE FROM reports WHERE created<?",now-30*86400000);
    this.sql.exec("DELETE FROM feedback WHERE created<?",now-90*86400000);
    this.sql.exec("DELETE FROM cafe_votes WHERE day<?",new Date(now).toISOString().slice(0,10));
    this.sql.exec("DELETE FROM notes WHERE created<? OR (created<? AND json_extract(body,'$.kind')='notice')",now-7*86400000,now-10800000);
  }
  async close() {}
}
