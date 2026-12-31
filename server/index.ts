import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomInt, randomUUID, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import next from "next";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import { avatars, moods, objects, reactions, threshold, utcDay, type Guest, type Person, type Message, type RoomState, type ClientEvents, type ServerEvents, type ActivityType, type Ack } from "../lib/protocol";
import { profileSchema, placementSchema, messageSchema, moveSchema, reactionSchema, idSchema } from "../lib/validation";
import { worldSvg } from "../lib/world-art";
import { readSession, signSession, cookieToken, sessionCookie } from "./session";
import { MemoryStore, PgStore, type Store } from "./store";
import { RateLimiter } from "./rate";
import { ActivityEngine, definitions } from "./activities";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const production = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);
const origin = process.env.PUBLIC_ORIGIN?.replace(/\/$/, "");
const secret = process.env.SESSION_SECRET || (!production ? randomBytes(32).toString("hex") : "");
if (production && (!origin || !origin.startsWith("https://") || secret.length < 32 || !process.env.DATABASE_URL)) {
  throw new Error("Production requires HTTPS PUBLIC_ORIGIN, SESSION_SECRET (32+ characters), and DATABASE_URL.");
}
const store: Store = process.env.DATABASE_URL ? new PgStore(process.env.DATABASE_URL) : new MemoryStore();
const rate = new RateLimiter();
const cooldown = Number(process.env.ACTIVITY_COOLDOWN_MS || 30000);
const capacity = Number(process.env.MAX_PARTICIPANTS || 100);
if (!Number.isFinite(cooldown) || cooldown < 0 || !Number.isInteger(capacity) || capacity < 2) throw new Error("Invalid room configuration");
const engine = new ActivityEngine(cooldown);
const scheduledType = process.env.EVENT_ACTIVITY || "great-divide";
if (!(scheduledType in definitions)) throw new Error("Invalid EVENT_ACTIVITY");
const nextApp = next({ dev: !production, hostname: "0.0.0.0", port });
await nextApp.prepare();
if (store instanceof PgStore) await store.check();
await store.archive(utcDay());
let messages: Message[] = await store.messages();
let publicNotes = (await store.notes("approved")).map(({id,text})=>({id,text}));
async function accountTime(id: string, m: Member, until: number) {
  let cursor=m.accounted;
  while (cursor < until) {
    const day=utcDay(cursor), midnight=Date.parse(day+"T00:00:00Z")+86400000;
    const end=Math.min(until,midnight), seconds=Math.floor((end-cursor)/1000);
    if (seconds>0) { await store.visit(id,day); await store.addTime(id,day,seconds); }
    cursor=end;
  }
  m.accounted=until;
}
type Member = { person: Person; socket: Socket<ClientEvents, ServerEvents>; seen: number; blocks: Set<string>; lastText: string; repeats: number; accounted: number };
const members = new Map<string, Member>();
const topics: Array<{id:string;text:string;author?:string;created:number;votes:Set<string>}> = [
  {id:randomUUID(),text:"What small thing made your day better?",created:Date.now(),votes:new Set()},
  {id:randomUUID(),text:"What would your ideal late-night café serve?",created:Date.now(),votes:new Set()},
  {id:randomUUID(),text:"Which fictional place would you visit for a day?",created:Date.now(),votes:new Set()}
];
let work = Promise.resolve();
function enqueue(fn: () => Promise<void> | void) {
  const p = work.then(fn);
  work = p.catch(e => { console.error("Room operation failed", e instanceof Error ? e.message : "unknown"); });
  return p;
}
function active() { return new Set([...members].filter(([,m]) => Date.now() - m.seen < 70000).map(([id])=>id)); }
function stateFor(id: string): RoomState {
  const now = Date.now(), ids = active(), m = members.get(id);
  engine.prune(ids, now);
  return {
    environment: new Date(now).getUTCHours() >= 7 && new Date(now).getUTCHours() < 19 ? "day" : "night",
    notes: publicNotes,
    topics: topics.map(t=>({id:t.id,text:t.text,votes:t.votes.size,voted:t.votes.has(id)})).sort((a,b)=>b.votes-a.votes),
    people: [...members.values()].map(m=>m.person),
    messages: messages.filter(x=>x.created > now-86400000 && !m?.blocks.has(x.author.id)),
    bored: { votes: engine.voteCount(), required: threshold(ids.size), voted: engine.voting(id), cooldownUntil: engine.cooldownUntil },
    activity: engine.view(id,now), world: currentWorld,
    nextEvent: nextScheduled(now)
  };
}
let currentWorld = await store.world(utcDay());
function nextScheduled(now: number) {
  // Optional recurring UTC hour, shared by all viewers.
  const raw = process.env.EVENT_UTC_HOUR;
  if (raw === undefined || raw === "") return null;
  const h = Number(raw); if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  const d = new Date(now); d.setUTCHours(h,0,0,0); if (+d <= now) d.setUTCDate(d.getUTCDate()+1);
  return +d;
}
let broadcastTimer: ReturnType<typeof setTimeout> | undefined;
function broadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = undefined;
    for (const [id,m] of members) if (m.socket.connected) m.socket.emit("room:state", stateFor(id));
  }, 200);
}
function validOrigin(req: IncomingMessage) {
  const o = req.headers.origin;
  if (o) return origin ? o === origin : (() => { try { return new URL(o).host === req.headers.host; } catch { return false; } })();
  return req.headers["sec-fetch-site"] === "same-origin";
}
function ip(req: IncomingMessage) {
  if (process.env.TRUST_PROXY === "1") return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",")[0].trim();
  return req.socket.remoteAddress || "unknown";
}
function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" });
  res.end(JSON.stringify(data));
}
async function body(req: IncomingMessage) {
  let size = 0; const chunks: Buffer[] = [];
  for await (const chunk of req) { const b = Buffer.from(chunk); size += b.length; if (size > 4096) throw new Error("Body too large"); chunks.push(b); }
  return JSON.parse(Buffer.concat(chunks).toString() || "{}") as unknown;
}
function adminOK(req: IncomingMessage) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 32) return false;
  const provided = String(req.headers.authorization || "").replace(/^Bearer /, "");
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(token), hash(provided));
}
const handleNext = nextApp.getRequestHandler();
const http = createServer(async (req,res) => {
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  if (production) res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname.startsWith("/api/admin/") && !rate.allow("admin:"+ip(req),60,60000)) return json(res,429,{error:"Too many requests"});
    if (url.pathname === "/api/status" && req.method === "GET") {
      return json(res,200,{ online:active().size });
    }
    if (url.pathname === "/api/session" && req.method === "GET") {
      const id = readSession(cookieToken(req),secret);
      const guest = id && !await store.banned(id) ? await store.guest(id) : null;
      return json(res,200,{guest});
    }
    if (url.pathname === "/api/session" && req.method === "POST") {
      if (!validOrigin(req)) return json(res,403,{error:"Invalid origin"});
      if (!rate.allow("session:"+ip(req),20,60000)) return json(res,429,{error:"Please try again later"});
      const parsed = z.object({ age:z.literal(true), rules:z.literal(true) }).safeParse(await body(req));
      if (!parsed.success) return json(res,400,{error:"Confirm your age and the rules"});
      const existingId = readSession(cookieToken(req),secret);
      let guest = existingId ? await store.guest(existingId) : null;
      if (guest && await store.banned(guest.id)) return json(res,403,{error:"This guest is temporarily suspended"});
      if (!guest) {
        const names = ["Moss","Pebble","Cedar","Cloud","Maple","Dusk","Fern","Puddle"];
        guest = { id:randomUUID(), name:names[randomInt(names.length)] + " " + randomInt(100,1000), avatar:avatars[randomInt(avatars.length)], mood:"" };
        await store.saveGuest(guest);
      }
      res.setHeader("Set-Cookie",sessionCookie(signSession(guest.id,secret),production));
      return json(res,200,{guest});
    }
    if (url.pathname === "/api/gallery" && req.method === "GET") return json(res,200,{days:await store.gallery()});
    if (url.pathname === "/api/stats" && req.method === "GET") return json(res,200,await store.stats(utcDay()));
    if (url.pathname === "/api/world.svg" && req.method === "GET") {
      const day = url.searchParams.get("day") || utcDay();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > utcDay()) return json(res,400,{error:"Invalid date"});
      const w = await store.world(day);
      res.writeHead(200,{"Content-Type":"image/svg+xml","Cache-Control":day < utcDay() ? "public, max-age=86400" : "no-store","Content-Security-Policy":"default-src 'none'; sandbox"});
      return res.end(worldSvg(w.placements));
    }
    if (url.pathname === "/api/admin/notes" && req.method === "GET") {
      if (!adminOK(req)) return json(res,401,{error:"Unauthorized"});
      return json(res,200,{notes:await store.notes("pending")});
    }
    if (url.pathname === "/api/admin/reports" && req.method === "GET") {
      if (!adminOK(req)) return json(res,401,{error:"Unauthorized"});
      return json(res,200,{reports:await store.reports()});
    }
    if (url.pathname === "/api/admin/action" && req.method === "POST") {
      if (!adminOK(req)) return json(res,401,{error:"Unauthorized"});
      const p = z.object({ action:z.enum(["resolve","ban","approve-note","reject-note"]), id:idSchema }).safeParse(await body(req));
      if (!p.success) return json(res,400,{error:"Invalid action"});
      await enqueue(async()=>{
        if (p.data.action === "resolve") await store.resolve(p.data.id);
        else if (p.data.action === "ban") { await store.ban(p.data.id,Date.now()+3600000); members.get(p.data.id)?.socket.disconnect(true); }
        else {
          await store.reviewNote(p.data.id,p.data.action==="approve-note"?"approved":"rejected");
          publicNotes=(await store.notes("approved")).map(({id,text})=>({id,text})); broadcast();
        }
      });
      return json(res,200,{ok:true});
    }
    if (url.pathname === "/health") {
      try { if (store instanceof PgStore) await store.check(); return json(res,200,{ok:true}); }
      catch { return json(res,503,{ok:false}); }
    }
    return await handleNext(req,res);
  } catch (e) {
    console.error("HTTP request failed", e instanceof Error ? e.message : "unknown");
    if (!res.headersSent) json(res,400,{error:"Request failed"}); else res.end();
  }
});
const io = new Server<ClientEvents, ServerEvents>(http, {
  maxHttpBufferSize:4096, allowRequest:(req,cb)=>cb(null,validOrigin(req)),
  pingInterval:20000, pingTimeout:20000
});
io.use(async (socket, done) => {
  try {
    const id = readSession(cookieToken(socket.request),secret);
    if (!id || await store.banned(id)) return done(new Error("Session required"));
    const guest = await store.guest(id);
    if (!guest) return done(new Error("Session required"));
    if (members.size >= capacity && !members.has(id)) return done(new Error("Lounge is full"));
    socket.data.guest = guest;
    socket.data.blocks = await store.blocks(id);
    done();
  } catch { done(new Error("Connection failed")); }
});
io.on("connection", socket => {
  const guest = socket.data.guest as Guest;
  const id = guest.id;
  const { country: _privateCountry, ...publicGuest } = guest;
  const member: Member = { person:{...publicGuest,x:0.15+Math.random()*0.7,y:0.72+Math.random()*0.15,seat:null,typing:false}, socket, seen:Date.now(), blocks:new Set(socket.data.blocks as string[]), lastText:"", repeats:0, accounted:Date.now() };
  if (members.size >= capacity && !members.has(id)) { socket.disconnect(true); return; }
  const previous = members.get(id);
  members.set(id,member);
  if (previous) { void enqueue(()=>accountTime(id,previous,Date.now())).catch(()=>{}); previous.socket.disconnect(true); }
  void enqueue(async()=>{ await store.visit(id,utcDay()); broadcast(); }).catch(()=>{});
  function guarded<T>(key: string, max: number, ms: number, schema: z.ZodType<T>, payload: unknown, ack: Ack | undefined, fn: (data:T)=>Promise<void> | void) {
    if (typeof ack !== "function") return;
    void enqueue(async()=>{
      if (members.get(id) !== member || await store.banned(id)) return ack({ok:false,error:"Session unavailable"});
      if (!rate.allow(id+":"+key,max,ms)) return ack({ok:false,error:"Slow down a little"});
      const parsed = schema.safeParse(payload);
      if (!parsed.success) return ack({ok:false,error:"Invalid input"});
      try { await fn(parsed.data); ack({ok:true}); broadcast(); }
      catch (e) { ack({ok:false,error:e instanceof Error && /^(Reply unavailable|Please avoid repeating messages|Message violates community rules|Message unavailable|Guest unavailable|Seat occupied|Interaction unavailable|Voting is unavailable right now|No activity to join|Action unavailable|Solo activity unavailable|You already contributed today or that square is occupied|Please keep topics safe and link-free|Topic already on the wall|The topic wall is full for now|Topic unavailable)$/.test(e.message) ? e.message : "Action failed"}); }
    }).catch(()=>ack({ok:false,error:"Action failed"}));
  }
  socket.on("note:submit",(text,ack)=>guarded("note",2,86400000,z.string().trim().min(5).max(240),text,ack,async t=>{
    if (/https?:\/\/|\b(?:kill yourself|kys)\b/i.test(t)) throw new Error("Please keep topics safe and link-free");
    await store.addNote({id:randomUUID(),guest:id,text:t,status:"pending",created:Date.now()});
  }));
  socket.on("topic:submit",(text,ack)=>guarded("topic-submit",2,3600000,z.string().trim().min(5).max(120),text,ack,t=>{
    if (/https?:\/\/|\b(?:kill yourself|kys)\b/i.test(t)) throw new Error("Please keep topics safe and link-free");
    if (topics.some(v=>v.text.toLowerCase()===t.toLowerCase())) throw new Error("Topic already on the wall");
    if (topics.length >= 20) throw new Error("The topic wall is full for now");
    topics.push({id:randomUUID(),text:t,author:id,created:Date.now(),votes:new Set()});
  }));
  socket.on("topic:vote",(target,ack)=>guarded("topic-vote",12,10000,idSchema,target,ack,t=>{
    const topic=topics.find(v=>v.id===t); if(!topic) throw new Error("Topic unavailable");
    if(topic.votes.has(id)) topic.votes.delete(id); else topic.votes.add(id);
  }));
  socket.on("chat:send",(data,ack)=>guarded("chat",5,10000,messageSchema,data,ack,async d=>{
    if (d.replyTo && !messages.some(m=>m.id===d.replyTo && !member.blocks.has(m.author.id))) throw new Error("Reply unavailable");
    const normalized = d.text.toLowerCase().replace(/\s+/g," ");
    member.repeats = normalized === member.lastText ? member.repeats+1 : 0;
    if (member.repeats >= 2) throw new Error("Please avoid repeating messages");
    member.lastText = normalized;
    if (/\b(?:kill yourself|kys)\b/i.test(d.text)) throw new Error("Message violates community rules");
    const m: Message = {id:randomUUID(),author:{id,name:member.person.name,avatar:member.person.avatar,mood:member.person.mood},text:d.text,created:Date.now(),replyTo:d.replyTo || null,reactions:{}};
    await store.message(m); messages.push(m); messages = messages.slice(-100); member.person.typing = false;
  }));
  socket.on("chat:react",(data,ack)=>guarded("react",12,10000,z.object({id:idSchema,emoji:reactionSchema}),data,ack,async d=>{
    const m = messages.find(m=>m.id===d.id && !member.blocks.has(m.author.id)); if (!m) throw new Error("Message unavailable");
    const copy = structuredClone(m), list = copy.reactions[d.emoji] || [];
    copy.reactions[d.emoji] = list.includes(id) ? list.filter(v=>v!==id) : [...list,id];
    await store.react(copy); messages = messages.map(v=>v.id===copy.id ? copy : v);
  }));
  socket.on("chat:typing",v=>{
    if (typeof v === "boolean" && members.get(id)===member && rate.allow(id+":typing",8,10000) && member.person.typing !== v) {
      member.person.typing = v; if (v) typingUntil.set(id,Date.now()+5000); else typingUntil.delete(id); broadcast();
    }
  });
  socket.on("user:block",(target,ack)=>guarded("block",10,60000,idSchema,target,ack,async t=>{
    if (t===id || !await store.guest(t)) throw new Error("Guest unavailable");
    await store.block(id,t); member.blocks.add(t);
  }));
  socket.on("report:send",(data,ack)=>guarded("report",5,60000,z.object({id:idSchema,reason:z.string().trim().min(3).max(300)}),data,ack,async d=>{
    const m = messages.find(m=>m.id===d.id && !member.blocks.has(m.author.id));
    if (!m || m.author.id===id) throw new Error("Message unavailable");
    await store.report({id:randomUUID(),reporter:id,target:m.author.id,messageId:m.id,reason:d.reason,evidence:m,created:Date.now(),status:"open"});
  }));
  socket.on("avatar:move",(data,ack)=>guarded("move",12,1000,moveSchema,data,ack,d=>{
    if (d.seat != null && [...members].some(([other,m])=>other!==id && m.person.seat===d.seat)) throw new Error("Seat occupied");
    if (d.seat != null) { member.person.seat=d.seat; member.person.x=0.13+d.seat*0.145; member.person.y=0.64; }
    else { member.person.x=d.x; member.person.y=d.y; member.person.seat=null; }
  }));
  socket.on("avatar:update",(data,ack)=>guarded("profile",5,60000,profileSchema,data,ack,async d=>{
    const g = {id,...d}; await store.saveGuest(g); await store.visit(id,utcDay());
    const {country: _country, ...publicProfile}=d; Object.assign(member.person,publicProfile);
  }));
  socket.on("avatar:gesture",(data,ack)=>guarded("gesture",5,10000,z.object({emoji:reactionSchema,target:idSchema.optional()}),data,ack,d=>{
    if (d.target && (member.blocks.has(d.target) || members.get(d.target)?.blocks.has(id))) throw new Error("Interaction unavailable");
    const event = {from:id,...d};
    if (d.target) { members.get(d.target)?.socket.emit("avatar:gesture",event); socket.emit("avatar:gesture",event); }
    else for (const [other,m] of members) if (!m.blocks.has(id)) m.socket.emit("avatar:gesture",event);
  }));
  socket.on("bored:toggle",ack=>guarded("bored",6,10000,z.undefined(),undefined,ack,()=>{
    const ids = active();
    if (!engine.toggle(id,ids,threshold(ids.size),Date.now())) throw new Error("Voting is unavailable right now");
  }));
  socket.on("activity:join",ack=>guarded("join-activity",5,10000,z.undefined(),undefined,ack,()=>{
    if (!engine.join(id)) throw new Error("No activity to join");
  }));
  socket.on("activity:action",(data,ack)=>guarded("activity",12,10000,z.object({option:z.number().int().optional(),x:z.number().int().optional(),y:z.number().int().optional(),type:z.enum(objects).optional()}),data,ack,d=>{
    if (!engine.action(id,d,Date.now())) throw new Error("Action unavailable");
  }));
  socket.on("activity:solo", (type: ActivityType, ack: Ack)=>{
    guarded("solo",3,60000,z.enum(Object.keys(definitions) as [ActivityType,...ActivityType[]]),type,ack,t=>{
      if (active().size!==1 || !engine.start(t,Date.now(),true)) throw new Error("Solo activity unavailable");
      engine.join(id);
    });
  });
  socket.on("world:contribute",(data,ack)=>guarded("world",4,60000,placementSchema,data,ack,async p=>{
    if (!await store.place(utcDay(),id,p)) throw new Error("You already contributed today or that square is occupied");
    currentWorld = await store.world(utcDay());
  }));
  socket.on("presence:heartbeat", ()=>{ if (members.get(id)===member) member.seen=Date.now(); });
  socket.on("disconnect",()=>{
    if (members.get(id)!==member) return;
    members.delete(id); typingUntil.delete(id); engine.leave(id); void enqueue(()=>accountTime(id,member,Date.now())).catch(()=>{}); broadcast();
  });
});
const typingUntil = new Map<string,number>();
let day = utcDay(), hour = new Date().getUTCHours(), lastMaintenance = 0, scheduled = nextScheduled(Date.now());
const timer = setInterval(()=>{
  void enqueue(async()=>{
    const now=Date.now(); let changed=false;
    if (new Date(now).getUTCHours()!==hour) { hour=new Date(now).getUTCHours(); changed=true; }
    for (const [id,m] of members) {
      if (now-m.accounted >= 60000) await accountTime(id,m,now);
      if (now-m.seen > 70000) { m.socket.disconnect(true); changed=true; }
      if ((typingUntil.get(id) ?? Infinity)<now) { m.person.typing=false; typingUntil.delete(id); changed=true; }
    }
    const previousActivity=engine.current?.id;
    engine.reconcile(active(),now);
    if (previousActivity!==engine.current?.id) changed=true;
    for (let i=topics.length-1;i>=0;i--) if (topics[i].author && now-topics[i].created>7200000) { topics.splice(i,1); changed=true; }
    const result = engine.tick(now);
    if (result) { await store.result(result.id,result.type,result.start,result.end,result.result); changed=true; }
    if (engine.current) changed=true;
    if (scheduled && now>=scheduled) {
      if (active().size>=2) engine.start(scheduledType as ActivityType,now);
      scheduled=nextScheduled(now); changed=true;
    }
    if (utcDay(now)!==day) { day=utcDay(now); await store.archive(day); currentWorld=await store.world(day); publicNotes=(await store.notes("approved")).map(({id,text})=>({id,text})); changed=true; }
    if (now-lastMaintenance>3600000) {
      await store.prune(); messages=await store.messages(); rate.prune(); lastMaintenance=now;
    }
    if (changed) broadcast();
  }).catch(()=>{});
},1000);
http.listen(port,"0.0.0.0",()=>console.log("Bored Together listening on "+port+(process.env.DATABASE_URL ? "" : " (development memory storage)")));
async function shutdown() {
  clearInterval(timer); await enqueue(async()=>{for(const [id,m] of members) await accountTime(id,m,Date.now());}); io.close(); http.close(); await work; await store.close(); process.exit(0);
}
process.once("SIGTERM",shutdown); process.once("SIGINT",shutdown);
