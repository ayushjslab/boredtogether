import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import next from "next";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { Server } from "socket.io";
import { z } from "zod";
import { utcDay, roomCapacity, ROOM_FULL, type Guest, type ClientEvents, type ServerEvents } from "../lib/protocol";
import { idSchema, sessionSchema } from "../lib/validation";
import { NICKNAME_ERROR } from "../lib/nicknames";
import { newGuest } from "./guest";
import { worldSvg } from "../lib/world-art";
import { readSession, signSession, cookieToken, sessionCookie } from "./session";
import { MemoryStore, PgStore, type Store } from "./store";
import { SocialService, SocialError } from "./social";
import { DeviceSessions } from "./device";
import { RateLimiter } from "./rate";
import { definitions } from "./activities";
import { createRoom, type RoomPeer } from "./room";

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
const social = new SocialService(store);
const device = new DeviceSessions(store);
const cooldown = Number(process.env.ACTIVITY_COOLDOWN_MS || 30000);
const capacity = roomCapacity(process.env.MAX_PARTICIPANTS);
if (!Number.isFinite(cooldown) || cooldown < 0 || !Number.isInteger(capacity) || capacity < 2) throw new Error("Invalid room configuration");
const scheduledType = process.env.EVENT_ACTIVITY || "great-divide";
if (!Object.hasOwn(definitions, scheduledType)) throw new Error("Invalid EVENT_ACTIVITY");
const nextApp = next({ dev: !production, hostname: "0.0.0.0", port });
await nextApp.prepare();
if (store instanceof PgStore) await store.check();
const room = await createRoom(store, {capacity,cooldown,eventHour:process.env.EVENT_UTC_HOUR,eventActivity:scheduledType}, rate);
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
    if (url.pathname.startsWith("/api/")) url.pathname=url.pathname.replace(/\/+$/,"");
    if (url.pathname === "/api/status" && req.method === "GET") {
      return json(res,200,{ online:room.active().size, capacity, full:!room.available(), canJoin:room.available(readSession(cookieToken(req),secret)) });
    }
    if (url.pathname === "/api/session" && req.method === "GET") {
      const id = readSession(cookieToken(req),secret);
      const guest = id && !await store.banned(id) ? await store.guest(id) : null;
      if(guest)res.setHeader("Set-Cookie",sessionCookie(signSession(guest.id,secret),production));
      return json(res,200,{guest});
    }
    if (url.pathname === "/api/session" && req.method === "POST") {
      if (!validOrigin(req)) return json(res,403,{error:"Invalid origin"});
      if (!rate.allow("session:"+ip(req),20,60000)) return json(res,429,{error:"Please try again later"});
      const parsed = sessionSchema.safeParse(await body(req));
      if (!parsed.success) return json(res,400,{error:parsed.error.issues.some(i=>i.path[0]==="name")?NICKNAME_ERROR:"Confirm your age and the rules"});
      const existingId = readSession(cookieToken(req),secret);
      let guest = existingId ? await store.guest(existingId) : null;
      if (guest && await store.banned(guest.id)) return json(res,403,{error:"This guest is temporarily suspended"});
      if (!room.available(guest?.id)) return json(res,503,{error:ROOM_FULL});
      if (!guest) {
        guest = newGuest(parsed.data.name,room.nicknameFor);
        await store.saveGuest(guest);
      }
      res.setHeader("Set-Cookie",sessionCookie(signSession(guest.id,secret),production));
      return json(res,200,{guest});
    }
    if(url.pathname==="/api/session/device"){
      if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
      if(!validOrigin(req))return json(res,403,{error:"Invalid origin"});
      if(!rate.allow("device:"+ip(req),40,60000))return json(res,429,{error:"Try again later"});
      try{const result=await device.handle(readSession(cookieToken(req),secret),await body(req));if(result.guest)res.setHeader("Set-Cookie",sessionCookie(signSession(result.guest.id,secret),production));return json(res,200,result.data);}
      catch(e){if(e instanceof SocialError)return json(res,e.status,{error:e.message});throw e;}
    }
    if (url.pathname === "/api/social" || url.pathname === "/api/social/messages") {
      const id=readSession(cookieToken(req),secret);
      if(!id||!await store.guest(id)||await store.banned(id))return json(res,401,{error:"Session required"});
      if(!rate.allow("social:"+id,90,60000))return json(res,429,{error:"Slow down a little"});
      try {
        if(req.method==="GET")return json(res,200,await room.enqueue<unknown>(()=>url.pathname.endsWith("/messages")?social.history(id,url.searchParams.get("contact")):social.list(id)));
        if(req.method!=="POST"||url.pathname!=="/api/social")return json(res,405,{error:"Method not allowed"});
        if(!validOrigin(req))return json(res,403,{error:"Invalid origin"});
        const data=await body(req);
        const action=data&&typeof data==="object"&&"action" in data?data.action:null;
        if(action==="request"&&!rate.allow("friend-request:"+id,6,60000))return json(res,429,{error:"Slow down a little"});
        if(action==="report"&&!rate.allow("private-report:"+id,5,60000))return json(res,429,{error:"Slow down a little"});
        if(!rate.allow("social-write:"+id,25,60000))return json(res,429,{error:"Slow down a little"});
        return json(res,200,await room.enqueue(async()=>{if(await store.banned(id))throw new SocialError("Session required",401);const r=await social.change(id,data);await room.refreshBlocks(id);room.notifySocial(r.notify);return {ok:true};}));
      }catch(e){if(e instanceof SocialError)return json(res,e.status,{error:e.message});throw e;}
    }
    if (url.pathname === "/api/gallery" && req.method === "GET") return json(res,200,{days:await store.gallery()});
    if (url.pathname === "/api/stats" && req.method === "GET") return json(res,200,await store.stats(utcDay()));
    if (url.pathname === "/api/world.svg" && req.method === "GET") {
      const day = url.searchParams.get("day") || utcDay();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > utcDay()) return json(res,400,{error:"Invalid date"});
      const w = await store.world(day);
      res.writeHead(200,{"Content-Type":"image/svg+xml","Cache-Control":day < utcDay() ? "public, max-age=86400" : "no-store","Content-Security-Policy":"default-src 'none'; sandbox"});
      return res.end(worldSvg(w.placements,day));
    }
    if (url.pathname === "/api/admin/feedback" && req.method === "GET") {
      if (!adminOK(req)) return json(res,401,{error:"Unauthorized"});
      return json(res,200,{feedback:await store.feedback()});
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
      const p = z.object({ action:z.enum(["resolve","ban","remove-message","approve-note","reject-note"]), id:idSchema }).safeParse(await body(req));
      if (!p.success) return json(res,400,{error:"Invalid action"});
      await room.enqueue(async()=>{
        if (p.data.action === "resolve") await store.resolve(p.data.id);
        else if (p.data.action === "remove-message") await room.removeMessage(p.data.id);
        else if (p.data.action === "ban") { await store.ban(p.data.id,Date.now()+3600000); room.disconnect(p.data.id); }
        else {
          await store.reviewNote(p.data.id,p.data.action==="approve-note"?"approved":"rejected");
          await room.refreshNotes();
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
    if (!room.available(id)) return done(new Error(ROOM_FULL));
    socket.data.guest = guest;
    [socket.data.blocks,socket.data.blockedBy] = await Promise.all([store.blocks(id),store.blockedBy(id)]);
    done();
  } catch { done(new Error("Connection failed")); }
});
io.on("connection", socket => room.connect(socket as unknown as RoomPeer, socket.data.guest as Guest, socket.data.blocks as string[], socket.data.blockedBy as string[]));
const timer = setInterval(()=>{void room.tick().catch(()=>{});},1000);
http.listen(port,"0.0.0.0",()=>console.log("Bored Together listening on "+port+(process.env.DATABASE_URL ? "" : " (development memory storage)")));
async function shutdown() {
  clearInterval(timer); await room.shutdown(); io.close(); http.close(); await store.close(); process.exit(0);
}
process.once("SIGTERM",shutdown); process.once("SIGINT",shutdown);
