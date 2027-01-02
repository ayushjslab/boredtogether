import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { utcDay, roomCapacity, ROOM_FULL, type Guest, type ClientEvents, type ServerEvents, type Ack } from "../lib/protocol";
import { idSchema, sessionSchema } from "../lib/validation";
import { NICKNAME_ERROR } from "../lib/nicknames";
import { newGuest } from "../server/guest";
import { worldSvg } from "../lib/world-art";
import { readSession, signSession, sessionCookie } from "../server/session";
import { createRoom, type RoomPeer } from "../server/room";
import { SocialService, SocialError } from "../server/social";
import { DeviceSessions } from "../server/device";
import { RateLimiter } from "../server/rate";
import { SqliteStore } from "./store";

interface Env {
  ASSETS: Fetcher;
  LOUNGE: DurableObjectNamespace;
  SESSION_SECRET?: string;
  ADMIN_TOKEN?: string;
  MAX_PARTICIPANTS?: string;
  ACTIVITY_COOLDOWN_MS?: string;
  EVENT_UTC_HOUR?: string;
  EVENT_ACTIVITY?: string;
}
const securityHeaders = {
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "X-Frame-Options":"DENY",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=()"
};
function json(data:unknown,status=200,headers:Record<string,string>={}) {
  return Response.json(data,{status,headers:{"Cache-Control":"no-store",...securityHeaders,...headers}});
}
function originOK(req:Request) {return req.headers.get("Origin")===new URL(req.url).origin;}
function clientIP(req:Request) {return req.headers.get("CF-Connecting-IP") || "unknown";}
function cookie(req:Request) {return req.headers.get("Cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith("bt_session="))?.slice(11);}
async function body(req:Request) {
  const reader=req.body?.getReader();
  const chunks:Uint8Array[]=[];let size=0;
  if (reader) {
    while(true) { const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();throw new Error("Body too large");}chunks.push(value); }
  }
  const bytes=new Uint8Array(size);let offset=0;
  for (const c of chunks) {bytes.set(c,offset);offset+=c.length;}
  return JSON.parse(new TextDecoder().decode(bytes)||"{}");
}
function adminOK(req:Request,token:string|undefined) {
  if(!token||token.length<32)return false;
  const provided=req.headers.get("Authorization")||"";
  const hash=(s:string)=>createHash("sha256").update(s).digest();
  return timingSafeEqual(hash("Bearer "+token),hash(provided));
}
type Handler=(...args:unknown[])=>void;
class WorkerPeer implements RoomPeer {
  private handlers=new Map<string,Handler>();
  private closed=false;
  constructor(private ws:WebSocket, private onClosed:()=>void) {
    ws.accept();
    ws.addEventListener("message",e=>this.receive(e.data));
    ws.addEventListener("close",()=>this.finish());
    ws.addEventListener("error",()=>this.finish());
  }
  get connected() {return !this.closed&&this.ws.readyState===1;}
  on<E extends keyof ClientEvents>(event:E,listener:ClientEvents[E]):void;
  on(event:"disconnect",listener:()=>void):void;
  on(event:string,listener:unknown) {this.handlers.set(event,listener as Handler);}
  emit<E extends keyof ServerEvents>(event:E,...args:Parameters<ServerEvents[E]>) {this.send({event,args});}
  private send(data:unknown) {if(this.connected){try {this.ws.send(JSON.stringify(data));}catch{this.finish();}}}
  private receive(raw:unknown) {
    if(this.closed||typeof raw!=="string"||raw.length>4096)return;
    try {
      const msg=JSON.parse(raw);
      if(!msg||typeof msg.event!=="string"||!Array.isArray(msg.args)||msg.args.length>1)return;
      if(msg.event==="disconnect")return;
      const handler=this.handlers.get(msg.event);if(!handler)return;
      const noData=["presence:heartbeat","bored:toggle","activity:join","chess:join","chess:leave"].includes(msg.event);
      if(msg.args.length!==(noData?0:1))return;
      if(msg.event==="presence:heartbeat"||msg.event==="chat:typing") {handler(...msg.args);return;}
      if(typeof msg.id!=="number"||!Number.isSafeInteger(msg.id)||msg.id<0)return;
      const ack:Ack=r=>this.send({ack:msg.id,result:r});
      handler(...msg.args,ack);
    }catch{/* Malformed frames cannot change state. */}
  }
  private finish() {if(this.closed)return;this.closed=true;this.handlers.get("disconnect")?.();this.onClosed();}
  disconnect() {try{this.ws.close(4001,"Session disconnected");}catch{}this.finish();}
}
export class LoungeRoom {
  private store:SqliteStore;
  private social:SocialService;
  private device:DeviceSessions;
  private ready:Promise<Awaited<ReturnType<typeof createRoom>>>;
  private rate=new RateLimiter();
  private timer:ReturnType<typeof setInterval>|undefined;
  private peers=0;
  private capacity:number;
  constructor(private ctx:DurableObjectState,private env:Env) {
    this.store=new SqliteStore(ctx.storage.sql);
    this.social=new SocialService(this.store);
    this.device=new DeviceSessions(this.store);
    this.capacity=roomCapacity(env.MAX_PARTICIPANTS);
    this.ready=ctx.blockConcurrencyWhile(async()=>{
      const room=await createRoom(this.store,{capacity:this.capacity,cooldown:Math.max(0,Number(env.ACTIVITY_COOLDOWN_MS)||30000),eventHour:env.EVENT_UTC_HOUR,eventActivity:env.EVENT_ACTIVITY},this.rate);
      if(await ctx.storage.getAlarm()===null)await ctx.storage.setAlarm(Date.now()+3600000);
      return room;
    });
  }
  private startTimer(room:Awaited<ReturnType<typeof createRoom>>) {
    if(this.timer)return;
    this.timer=setInterval(()=>{this.ctx.waitUntil(room.tick().catch(e=>console.error("Room tick",e)));},1000);
  }
  private peerClosed() {
    this.peers=Math.max(0,this.peers-1);
    if(!this.peers&&this.timer){clearInterval(this.timer);this.timer=undefined;}
  }
  async alarm() {
    try{const room=await this.ready;await room.tick();}finally{await this.ctx.storage.setAlarm(Date.now()+3600000);}
  }
  async fetch(req:Request) {
    try {
      const room=await this.ready,url=new URL(req.url),path=url.pathname.replace(/\/+$/,"")||"/",method=req.method,secret=this.env.SESSION_SECRET;
      if(path==="/health")return json({ok:true,configured:!!secret&&secret.length>=32,features:["social","device-recovery"]});
      if(path==="/api/status"&&method==="GET")return json({online:room.active().size,capacity:this.capacity,full:!room.available(),canJoin:room.available(secret?readSession(cookie(req),secret):null)});
      if(path==="/api/gallery"&&method==="GET")return json({days:await this.store.gallery()});
      if(path==="/api/stats"&&method==="GET")return json(await this.store.stats(utcDay()));
      if(path==="/api/world.svg"&&method==="GET"){
        const day=url.searchParams.get("day")||utcDay();
        if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>utcDay())return json({error:"Invalid date"},400);
        return new Response(worldSvg((await this.store.world(day)).placements,day),{headers:{"Content-Type":"image/svg+xml","Cache-Control":day<utcDay()?"public, max-age=86400":"no-store","Content-Security-Policy":"default-src 'none'; sandbox",...securityHeaders}});
      }
      if(path.startsWith("/api/admin/")){
        if(!this.rate.allow("admin:"+clientIP(req),60,60000))return json({error:"Too many requests"},429);
        if(!adminOK(req,this.env.ADMIN_TOKEN))return json({error:"Unauthorized"},401);
        if(method==="GET"&&path==="/api/admin/feedback")return json({feedback:await this.store.feedback()});
        if(method==="GET"&&path==="/api/admin/notes")return json({notes:await this.store.notes("pending")});
        if(method==="GET"&&path==="/api/admin/reports")return json({reports:await this.store.reports()});
        if(method==="POST"&&path==="/api/admin/action"){
          const parsed=z.object({action:z.enum(["resolve","ban","remove-message","approve-note","reject-note"]),id:idSchema}).safeParse(await body(req));
          if(!parsed.success)return json({error:"Invalid action"},400);
          const {action,id}=parsed.data;
          await room.enqueue(async()=>{
            if(action==="resolve")await this.store.resolve(id);
            else if(action==="remove-message")await room.removeMessage(id);
            else if(action==="ban"){await this.store.ban(id,Date.now()+3600000);room.disconnect(id);}
            else {await this.store.reviewNote(id,action==="approve-note"?"approved":"rejected");await room.refreshNotes();}
          });
          return json({ok:true});
        }
        return json({error:"Not found"},404);
      }
      if(path==="/api/session/device"){
        if(!secret||secret.length<32)return json({error:"Session configuration missing"},503);
        if(method!=="POST")return json({error:"Method not allowed"},405);
        if(!originOK(req))return json({error:"Invalid origin"},403);
        if(!this.rate.allow("device:"+clientIP(req),40,60000))return json({error:"Try again later"},429);
        try{const result=await this.device.handle(readSession(cookie(req),secret),await body(req));return json(result.data,200,result.guest?{"Set-Cookie":sessionCookie(signSession(result.guest.id,secret),url.protocol==="https:")}:{});}
        catch(e){if(e instanceof SocialError)return json({error:e.message},e.status);throw e;}
      }
      if(path==="/api/social"||path==="/api/social/messages"){
        if(!secret||secret.length<32)return json({error:"Session configuration missing"},503);
        const id=readSession(cookie(req),secret);
        if(!id||!await this.store.guest(id)||await this.store.banned(id))return json({error:"Session required"},401);
        if(!this.rate.allow("social:"+id,90,60000))return json({error:"Slow down a little"},429);
        try{
          if(method==="GET")return json(await room.enqueue<unknown>(()=>path.endsWith("/messages")?this.social.history(id,url.searchParams.get("contact")):this.social.list(id)));
          if(method!=="POST"||path!=="/api/social")return json({error:"Method not allowed"},405);
          if(!originOK(req))return json({error:"Invalid origin"},403);
          const data=await body(req);
        const action=data&&typeof data==="object"&&"action" in data?data.action:null;
        if(action==="request"&&!this.rate.allow("friend-request:"+id,6,60000))return json({error:"Slow down a little"},429);
        if(action==="report"&&!this.rate.allow("private-report:"+id,5,60000))return json({error:"Slow down a little"},429);
          if(!this.rate.allow("social-write:"+id,25,60000))return json({error:"Slow down a little"},429);
          return json(await room.enqueue(async()=>{if(await this.store.banned(id))throw new SocialError("Session required",401);const r=await this.social.change(id,data);await room.refreshBlocks(id);room.notifySocial(r.notify);return {ok:true};}));
        }catch(e){if(e instanceof SocialError)return json({error:e.message},e.status);throw e;}
      }
      if(path==="/ws"||path==="/api/session") {
        if(!secret||secret.length<32)return json({error:"The site owner must configure SESSION_SECRET"},503);
        const id=readSession(cookie(req),secret);
        if(path==="/api/session"&&method==="GET"){const guest=id&&!await this.store.banned(id)?await this.store.guest(id):null;return json({guest},200,guest?{"Set-Cookie":sessionCookie(signSession(guest.id,secret),url.protocol==="https:")}:{});}
        if(path==="/api/session"&&method==="POST"){
          if(!originOK(req))return json({error:"Invalid origin"},403);
          if(!this.rate.allow("session:"+clientIP(req),20,60000))return json({error:"Try again later"},429);
          const parsed=sessionSchema.safeParse(await body(req));
          if(!parsed.success)return json({error:parsed.error.issues.some(i=>i.path[0]==="name")?NICKNAME_ERROR:"Confirm your age and the rules"},400);
          let guest=id?await this.store.guest(id):null;
          if(guest&&await this.store.banned(guest.id))return json({error:"This guest is temporarily suspended"},403);
          if(!room.available(guest?.id))return json({error:ROOM_FULL},503);
          if(!guest){
            guest=newGuest(parsed.data.name,room.nicknameFor);
            await this.store.saveGuest(guest);
          }
          return json({guest},200,{"Set-Cookie":sessionCookie(signSession(guest.id,secret),url.protocol==="https:")});
        }
        if(path==="/ws"&&method==="GET"){
          if(req.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({error:"WebSocket upgrade required"},426);
          if(!originOK(req)||!id||await this.store.banned(id))return json({error:"Session required"},403);
          const guest=await this.store.guest(id);
          if(!guest)return json({error:"Session required"},403);
          if(!room.available(id))return json({error:ROOM_FULL},503);
          const [blocks,blockedBy]=await Promise.all([this.store.blocks(id),this.store.blockedBy(id)]);
          await room.tick();
          if(!room.available(id))return json({error:ROOM_FULL},503);
          const pair=new WebSocketPair(),client=pair[0],server=pair[1];
          this.peers++;
          const peer=new WorkerPeer(server,()=>this.peerClosed());
          room.connect(peer,guest,blocks,blockedBy);
          if(this.peers>0)this.startTimer(room);
          return new Response(null,{status:101,webSocket:client});
        }
      }
      return json({error:"Not found"},404);
    }catch(e){console.error("Lounge error",e instanceof Error?e.message:"unknown");return json({error:"Request failed"},500);}
  }
}
export default {
  async fetch(req:Request,env:Env) {
    const path=new URL(req.url).pathname;
    if(path.startsWith("/api/")||path==="/ws"||path==="/health")return env.LOUNGE.get(env.LOUNGE.idFromName("global")).fetch(req);
    return env.ASSETS.fetch(req);
  }
} satisfies ExportedHandler<Env>;
