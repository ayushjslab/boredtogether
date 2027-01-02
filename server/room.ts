import {Community} from "./community";
import { cafeSchema } from "../lib/cafe";
import { CafeError, Tables } from "./tables";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { objects, threshold, utcDay, ROOM_FULL, type ChatChannel, type Guest, type Person, type Message, type RoomState, type ClientEvents, type ServerEvents, type ActivityType, type Ack } from "../lib/protocol";
import { profileSchema, placementSchema, messageSchema, moveSchema, reactionSchema, idSchema } from "../lib/validation";
import type { Store } from "./store";
import { RateLimiter } from "./rate";
import {availableNickname} from "../lib/nicknames";
import { ActivityEngine, definitions } from "./activities";
import { ChessTable } from "./chess";
import { findMentionedGuests, MAX_MENTIONS } from "../lib/mentions";

// The older group games are kept in the codebase but are not available in the lounge for now.
const GROUP_ACTIVITIES_ENABLED = false;

export interface RoomPeer {
  connected: boolean;
  on<E extends keyof ClientEvents>(event: E, listener: ClientEvents[E]): void;
  on(event: "disconnect", listener: () => void): void;
  emit<E extends keyof ServerEvents>(event: E, ...args: Parameters<ServerEvents[E]>): void;
  disconnect(close?: boolean): void;
}

export async function createRoom(store: Store, config: {capacity: number; cooldown: number; eventHour?: string; eventActivity?: string}, rate = new RateLimiter()) {
const {capacity, cooldown} = config;
const engine = new ActivityEngine(cooldown);
const chess = new ChessTable();
const scheduledType = config.eventActivity || "great-divide";
if (!Object.hasOwn(definitions, scheduledType)) throw new Error("Invalid EVENT_ACTIVITY");
await store.archive(utcDay());
let channelMessages:Record<ChatChannel,Message[]> = {general:await store.messages("general"),adult:await store.messages("adult")};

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
type Member = { person: Person; socket: RoomPeer; channel:ChatChannel; seen: number; blocks: Set<string>; blockedBy:Set<string>; lastText: string; repeats: number; accounted: number };
const members = new Map<string, Member>();
function blocked(a:string,b:string) {
  return !!(members.get(a)?.blocks.has(b)||members.get(b)?.blocks.has(a)
    ||members.get(a)?.blockedBy.has(b)||members.get(b)?.blockedBy.has(a));
}
const tables=new Tables(blocked);
const community=new Community(store,blocked);
await community.rollover(utcDay());
await community.refreshNotes();
const invites=new Map<string,{id:string;from:string;name:string;expires:number;share:boolean}>();
function exclusions(id:string) {
  const result=new Set(members.get(id)?.blocks);
  for(const other of members.get(id)?.blockedBy??[])result.add(other);
  for(const [other,m] of members) if(m.blocks.has(id))result.add(other);
  return result;
}
function blockPair(id:string,other:string) {
  members.get(other)?.blockedBy.add(id);
  tables.block(id,other);
  chess.block(id,other,Date.now());
  if(invites.get(id)?.from===other)invites.delete(id);
  if(invites.get(other)?.from===id)invites.delete(other);
}
async function joinChess(guest:Guest,share:boolean) {
  const waiting=chess.waiting;
  if(!chess.join(guest,Date.now(),other=>!blocked(guest.id,other),share))throw new CafeError("Chess seat unavailable");
  invites.clear();
  if(waiting&&chess.players.length===2) await community.recordGame(chess.players);

}
function nicknameFor(requested:string,id?:string) {
 const taken=[...members].filter(([other])=>other!==id).map(([,m])=>m.person.name);
 return availableNickname(requested,taken);
}
const topics: Array<{id:string;text:string;author?:string;created:number;votes:Set<string>}> = [
  {id:randomUUID(),text:"What small thing made your day better?",created:Date.now(),votes:new Set()},
  {id:randomUUID(),text:"What would your ideal late-night café serve?",created:Date.now(),votes:new Set()},
  {id:randomUUID(),text:"Which fictional place would you visit for a day?",created:Date.now(),votes:new Set()}
];
let work = Promise.resolve();
function enqueue<T>(fn: () => Promise<T> | T) {
  const p = work.then(fn);
  work = p.then(()=>{},e => { console.error("Room operation failed", e instanceof Error ? e.message : "unknown"); });
  return p;
}
function active(now = Date.now()) {
  return new Set([...members].filter(([,m]) => now - m.seen < 70000).map(([id])=>id));
}
function publishState() {
  const now = Date.now();
  const ids = active(now);
  engine.prune(ids, now);
  const hour = new Date(now).getUTCHours();
  const ranked = [...topics].sort((a, b) => b.votes.size - a.votes.size);
  const required = threshold(ids.size);
  const nextEvent = GROUP_ACTIVITIES_ENABLED ? nextScheduled(now) : null;

  for (const [id, member] of members) {
    if (!member.socket.connected) continue;
    const hidden=exclusions(id);
    const people=[...members.values()].map(m=>({...m.person,...tables.position(m.person.id),typing:!hidden.has(m.person.id)&&m.channel===member.channel&&m.person.typing}));
    const recent=channelMessages[member.channel].filter(message=>message.created>now-86_400_000);
    const mentionable=[...members].filter(([other,m])=>ids.has(other)&&m.channel===member.channel&&!member.blocks.has(other)&&!m.blocks.has(id)).map(([,m])=>({id:m.person.id,name:m.person.name,avatar:m.person.avatar,mood:m.person.mood}));
    const game=chess.view(id,hidden);
    const invitation=invites.get(id);
    const invite=invitation&&ids.has(invitation.from)&&!hidden.has(invitation.from)?
      {id:invitation.id,from:invitation.from,name:invitation.name}:undefined;
    const state: RoomState = {
      capacity,
      cafe:{now,...community.view(id,now),...tables.view(id),invite,occupied:chess.active&&!game,match:chess.listing(id,hidden)},
      environment: hour >= 7 && hour < 19 ? "day" : "night",
      notes: community.legacy(),
      topics: ranked.filter(t => !t.author || !member.blocks.has(t.author)).map(t => ({ id: t.id, text: t.text, votes: t.votes.size, voted: t.votes.has(id) })),
      blocked: [...member.blocks],
      people,
      mentionable,
      channel:member.channel,
      messages: hidden.size ? recent.filter(m => !hidden.has(m.author.id)) : recent,
      bored: { votes: engine.voteCount(), required, voted: engine.voting(id), cooldownUntil: engine.cooldownUntil, preferred:engine.preference(id), preferences:engine.preferenceCounts() },
      activity: engine.view(id, now),
      chess: game,
      world: {...currentWorld,contributed:worldContributors.has(id)},
      nextEvent
    };
    member.socket.emit("room:state", state);
  }
}
let currentWorld = await store.world(utcDay());
let worldContributors = new Set(await store.worldContributors(currentWorld.date));
async function refreshWorld(day:string) { currentWorld=await store.world(day); worldContributors=new Set(await store.worldContributors(day)); }
function nextScheduled(now: number) {
  // Optional recurring UTC hour, shared by all viewers.
  const raw = config.eventHour;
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
    publishState();
  }, 200);
}
function connect(socket: RoomPeer, guest: Guest, blocks: string[], blockedBy:string[]=[]) {
  const id = guest.id;
  const { country: _privateCountry, ...publicGuest } = guest;
  // Spread arrivals along the counter, above the table hit areas.
  const positions=[.38,.62,.14,.86,.26,.74,.5];
  const x=positions.find(x=>![...members.values()].some(m=>Math.abs(m.person.x-x)<.09))??.07+Math.random()*.86;
  const member: Member = { person:{...publicGuest,x,y:.62,seat:null,typing:false}, socket, channel:"general", seen:Date.now(), blocks:new Set(blocks),blockedBy:new Set(blockedBy), lastText:"", repeats:0, accounted:Date.now() };
  if (members.size >= capacity && !members.has(id)) { socket.emit("room:notice", ROOM_FULL); socket.disconnect(true); return; }
  const previous = members.get(id);
  members.set(id,member);
  tables.reconnect(id);
  chess.reconnect(id,Date.now());
  if (previous) {
    typingUntil.delete(id);
    void enqueue(() => accountTime(id, previous, member.accounted)).catch(() => {});
    previous.socket.disconnect(true);
  }
  void enqueue(async()=>{
    if(members.get(id)!==member)return;
    await store.visit(id,utcDay());
    await community.visit(id);
    broadcast();
  }).catch(()=>{});
  function guarded<T>(key: string, max: number, ms: number, schema: z.ZodType<T>, payload: unknown, ack: Ack | undefined, fn: (data:T)=>Promise<void> | void) {
    if (typeof ack !== "function") return;
    // Ignore stale connections and shed invalid or excess work before it reaches storage.
    if (members.get(id) !== member) return ack({ok:false,error:"Session unavailable"});
    if (!rate.allow(id+":"+key,max,ms)) return ack({ok:false,error:"Slow down a little"});
    const parsed = schema.safeParse(payload);
    if (!parsed.success) return ack({ok:false,error:"Invalid input"});
    void enqueue(async()=>{
      if (await store.banned(id) || members.get(id) !== member) {
        return ack({ok:false,error:"Session unavailable"});
      }
      try { await fn(parsed.data); ack({ok:true}); broadcast(); }
      catch (e) { ack({ok:false,error:e instanceof CafeError || e instanceof Error && /^(Reply unavailable|Please avoid repeating messages|Message violates community rules|Message unavailable|Guest unavailable|Seat occupied|Interaction unavailable|Voting is unavailable right now|No activity to join|Action unavailable|Solo activity unavailable|Activity unavailable|Chess seat unavailable|Illegal move|Chess game unavailable|Please wait before mentioning someone again|You can mention up to 5 people per message|Confirm you are an adult to enter|Channel changed, please try again|You already contributed today or that square is occupied|Please keep topics safe and link-free|Topic already on the wall|The topic wall is full for now|Topic unavailable|Your username is permanent\.)$/.test(e.message) ? e.message : "Action failed"}); }
    }).catch(()=>ack({ok:false,error:"Action failed"}));
  }
  socket.on("cafe:action",(payload,ack)=>guarded("cafe",30,10000,cafeSchema,payload,ack,async d=>{
    const [max,ms]=d.type==="say"?[5,10000]:d.type==="post"?[4,3600000]:d.type==="cat"?[1,6000]:
      ["flag","report","challenge","favorite","reset"].includes(d.type)?[5,60000]:[10,10000];
    if (!rate.allow(id+":cafe:"+d.type,max,ms)) throw new CafeError("Slow down a little");
    switch(d.type) {
      case "play":
        if(chess.waiting!==d.waiting||chess.players.includes(id)&&chess.active) throw new CafeError("Chess seat unavailable");
        return joinChess(member.person,d.share);
      case "watch":
        if(!chess.watch(id,d.game,d.watching,exclusions(id)))throw new CafeError("Game unavailable");
        return;
      case "challenge":
        if(d.target===id||!active().has(d.target)||blocked(id,d.target)||chess.active||invites.has(d.target)
            ||[...invites.values()].some(i=>i.from===id))throw new CafeError("Challenge unavailable");
        invites.set(d.target,{id:randomUUID(),from:id,name:member.person.name,share:d.share,expires:Date.now()+60_000});
        return;
      case "respond": {
        const invite=invites.get(id);
        if(!invite||invite.id!==d.invite)throw new CafeError("Invitation expired");
        invites.delete(id);
        if(!d.accept)return;
        const other=members.get(invite.from);
        if(!other||!active().has(invite.from)||blocked(id,invite.from)||chess.active||invite.expires<=Date.now()||await store.banned(invite.from)
          ||members.get(id)!==member||members.get(invite.from)!==other) throw new CafeError("Invitation expired");
        await joinChess(other.person,invite.share);
        return joinChess(member.person,d.share);
      }
      case "sit": case "stand": case "say": case "configure": case "flag":
        return tables.act(member.person,d,store);
      default: return community.act(member.person,d);
    }
  }));
  socket.on("feedback:submit",(text,ack)=>guarded("feedback",3,86400000,z.string().trim().min(5).max(500),text,ack,async t=>{
    await store.addFeedback({id:randomUUID(),text:t,created:Date.now()});
  }));
  socket.on("note:submit",(text,ack)=>guarded("note",2,86400000,z.string().trim().min(5).max(240),text,ack,async t=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Activity unavailable");
    if (/https?:\/\/|\b(?:kill yourself|kys)\b/i.test(t)) throw new Error("Please keep topics safe and link-free");
    await store.addNote({id:randomUUID(),guest:id,text:t,status:"pending",created:Date.now()});
  }));
  socket.on("topic:submit",(text,ack)=>guarded("topic-submit",2,3600000,z.string().trim().min(5).max(120),text,ack,t=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Activity unavailable");
    if (/https?:\/\/|\b(?:kill yourself|kys)\b/i.test(t)) throw new Error("Please keep topics safe and link-free");
    if (topics.some(v=>v.text.toLowerCase()===t.toLowerCase())) throw new Error("Topic already on the wall");
    if (topics.length >= 20) throw new Error("The topic wall is full for now");
    topics.push({id:randomUUID(),text:t,author:id,created:Date.now(),votes:new Set()});
  }));
  socket.on("topic:vote",(target,ack)=>guarded("topic-vote",12,10000,idSchema,target,ack,t=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Activity unavailable");
    const topic=topics.find(v=>v.id===t); if(!topic || (topic.author && member.blocks.has(topic.author))) throw new Error("Topic unavailable");
    if(topic.votes.has(id)) topic.votes.delete(id); else topic.votes.add(id);
  }));
  socket.on("chat:switch",(data,ack)=>guarded("chat-switch",20,60000,z.object({channel:z.enum(["general","adult"]),adultConsent:z.boolean().optional()}),data,ack,d=>{
    if(d.channel==="adult"&&d.adultConsent!==true)throw new Error("Confirm you are an adult to enter");
    member.channel=d.channel;member.person.typing=false;typingUntil.delete(id);
  }));
  socket.on("chat:send",(data,ack)=>guarded("chat",5,10000,messageSchema,data,ack,async d=>{
    if((d.channel??"general")!==member.channel)throw new Error("Channel changed, please try again");
    const messages=channelMessages[member.channel];
    if (d.replyTo && !messages.some(m=>m.id===d.replyTo && !blocked(id,m.author.id))) throw new Error("Reply unavailable");
    const online=active();
    const candidates=[...members].filter(([other,m])=>online.has(other)&&m.channel===member.channel).map(([other,m])=>({id:other,name:m.person.name}));
    const mentions=findMentionedGuests(d.text,candidates,d.mentionIds).filter(target=>target!==id&&!member.blocks.has(target)&&!members.get(target)?.blocks.has(id));
    if(mentions.length>MAX_MENTIONS)throw new Error("You can mention up to 5 people per message");
    if(mentions.length&&!rate.allow(id+":mentions",5,60000))throw new Error("Please wait before mentioning someone again");
    const normalized = d.text.toLowerCase().replace(/\s+/g," ");
    member.repeats = normalized === member.lastText ? member.repeats+1 : 0;
    if (member.repeats >= 2) throw new Error("Please avoid repeating messages");
    member.lastText = normalized;
    if (/\b(?:kill yourself|kys)\b/i.test(d.text)) throw new Error("Message violates community rules");
    const m: Message = {id:randomUUID(),author:{id,name:member.person.name,avatar:member.person.avatar,mood:member.person.mood},text:d.text,created:Date.now(),replyTo:d.replyTo || null,reactions:{},mentions,channel:member.channel};
    await store.message(m); messages.push(m); channelMessages[member.channel] = messages.slice(-100); member.person.typing = false;
    for(const target of mentions){const receiver=members.get(target);if(receiver&&receiver.channel===m.channel&&!receiver.blocks.has(id))receiver.socket.emit("chat:mention",{messageId:m.id,from:member.person.name,channel:member.channel});}
  }));
  socket.on("chat:react",(data,ack)=>guarded("react",12,10000,z.object({id:idSchema,emoji:reactionSchema}),data,ack,async d=>{
    const messages=channelMessages[member.channel];
    const m = messages.find(m=>m.id===d.id && !blocked(id,m.author.id)); if (!m) throw new Error("Message unavailable");
    const copy = structuredClone(m), list = copy.reactions[d.emoji] || [];
    copy.reactions[d.emoji] = list.includes(id) ? list.filter(v=>v!==id) : [...list,id];
    await store.react(copy); channelMessages[member.channel] = messages.map(v=>v.id===copy.id ? copy : v);
  }));
  socket.on("chat:typing",v=>{
    if (typeof v === "boolean" && members.get(id)===member && rate.allow(id+":typing",8,10000) && member.person.typing !== v) {
      member.person.typing = v; if (v) typingUntil.set(id,Date.now()+5000); else typingUntil.delete(id); broadcast();
    }
  });
  socket.on("user:block",(target,ack)=>guarded("block",10,60000,idSchema,target,ack,async t=>{
    if (t===id || !await store.guest(t)) throw new Error("Guest unavailable");
    await store.block(id,t); member.blocks.add(t); const [a,b]=id<t?[id,t]:[t,id]; await store.deleteEdge(a,b); notifySocial([id,t]);
    blockPair(id,t);
  }));
  socket.on("user:unblock",(target,ack)=>guarded("block",10,60000,idSchema,target,ack,async t=>{
    await store.unblock(id,t); member.blocks.delete(t); members.get(t)?.blockedBy.delete(id); notifySocial([id,t]);
  }));
  socket.on("report:send",(data,ack)=>guarded("report",5,60000,z.object({id:idSchema,reason:z.string().trim().min(3).max(300)}),data,ack,async d=>{
    const m = channelMessages[member.channel].find(m=>m.id===d.id && !blocked(id,m.author.id));
    if (!m || m.author.id===id) throw new Error("Message unavailable");
    await store.report({id:randomUUID(),reporter:id,target:m.author.id,messageId:m.id,reason:d.reason,evidence:m,created:Date.now(),status:"open"});
  }));
  socket.on("avatar:move",(data,ack)=>guarded("move",12,1000,moveSchema,data,ack,d=>{
    if (tables.at(id)) throw new CafeError("Leave your table to move around.");
    if (d.seat != null && [...members].some(([other,m])=>other!==id && m.person.seat===d.seat)) throw new Error("Seat occupied");
    if (d.seat != null) { member.person.seat=d.seat; member.person.x=0.204+d.seat*0.12; member.person.y=0.57; }
    else { member.person.x=d.x; member.person.y=d.y; member.person.seat=null; }
  }));
  socket.on("avatar:update",(data,ack)=>guarded("profile",5,60000,profileSchema,data,ack,async d=>{
    if(d.name!==member.person.name)throw new Error("Your username is permanent.");
    const g = {id,...d}; await store.saveGuest(g);
    const {country: _country, ...publicProfile}=d; Object.assign(member.person,publicProfile);
    await store.visit(id,utcDay());
  }));
  socket.on("avatar:gesture",(data,ack)=>guarded("gesture",5,10000,z.object({emoji:reactionSchema,target:idSchema.optional()}),data,ack,d=>{
    if (d.target && (!members.has(d.target)||blocked(id,d.target))) throw new Error("Interaction unavailable");
    const event = {from:id,...d};
    if (d.target) { members.get(d.target)?.socket.emit("avatar:gesture",event); socket.emit("avatar:gesture",event); }
    else for (const [other,m] of members) if (!m.blocks.has(id) && !member.blocks.has(other)) m.socket.emit("avatar:gesture",event);
  }));
  socket.on("bored:toggle",ack=>guarded("bored",6,10000,z.undefined(),undefined,ack,()=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Voting is unavailable right now");
    const ids = active();
    if (!engine.toggle(id,ids,threshold(ids.size),Date.now())) throw new Error("Voting is unavailable right now");
  }));
  socket.on("bored:choose",(type,ack)=>guarded("bored",6,10000,z.enum(Object.keys(definitions) as [ActivityType,...ActivityType[]]),type,ack,t=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Voting is unavailable right now");
    const ids=active();
    if(!engine.choose(id,t,ids,threshold(ids.size),Date.now()))throw new Error("Game voting is unavailable right now");
  }));
  socket.on("activity:join",ack=>guarded("join-activity",5,10000,z.undefined(),undefined,ack,()=>{
    if (!engine.join(id)) throw new Error("No activity to join");
  }));
  socket.on("activity:action",(data,ack)=>guarded("activity",12,10000,z.object({option:z.number().int().optional(),activityId:idSchema.optional(),round:z.number().int().min(0).optional(),x:z.number().int().optional(),y:z.number().int().optional(),type:z.enum(objects).optional()}),data,ack,d=>{
    if (!engine.action(id,d,Date.now())) throw new Error("Action unavailable");
  }));
  socket.on("activity:solo", (type: ActivityType, ack: Ack)=>{
    guarded("solo",3,60000,z.enum(Object.keys(definitions) as [ActivityType,...ActivityType[]]),type,ack,t=>{
      if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Solo activity unavailable");
      if (active().size!==1 || !engine.start(t,Date.now(),true)) throw new Error("Solo activity unavailable");
      engine.join(id);
    });
  });
  socket.on("chess:join",ack=>guarded("chess-join",6,10000,z.undefined(),undefined,ack,()=>{
    return joinChess(member.person,false);
  }));
  socket.on("chess:leave",ack=>guarded("chess-leave",6,10000,z.undefined(),undefined,ack,()=>{
    if(!chess.leave(id,Date.now()))throw new Error("Chess game unavailable");
  }));
  socket.on("chess:move",(data,ack)=>guarded("chess-move",30,10000,z.object({
    gameId:idSchema, from:z.string().regex(/^[a-h][1-8]$/), to:z.string().regex(/^[a-h][1-8]$/), promotion:z.enum(["q","r","b","n"]).optional()
  }),data,ack,d=>{
    if(!chess.move(id,d,Date.now()))throw new Error("Illegal move");
  }));
  socket.on("world:contribute",(data,ack)=>guarded("world",4,60000,placementSchema,data,ack,async p=>{
    if(!GROUP_ACTIVITIES_ENABLED)throw new Error("Activity unavailable");
    const today=utcDay();
    if(currentWorld.date!==today) await refreshWorld(today);
    if (!await store.place(today,id,p)) throw new Error("You already contributed today or that square is occupied");
    await refreshWorld(today);
  }));
  socket.on("presence:heartbeat", ()=>{ if (members.get(id)===member) member.seen=Date.now(); });
  socket.on("disconnect",()=>{
    if (members.get(id)!==member) return;
    const disconnectedAt = Date.now();
    members.delete(id);
    typingUntil.delete(id);
    engine.leave(id);
    tables.disconnect(id);
    chess.disconnect(id,disconnectedAt);
    void enqueue(() => {if(!members.has(id))community.disconnect(id);return accountTime(id, member, disconnectedAt);}).catch(() => {});
    broadcast();
  });
}
const typingUntil = new Map<string,number>();
let day = utcDay(), hour = new Date().getUTCHours(), lastMaintenance = 0, scheduled = GROUP_ACTIVITIES_ENABLED ? nextScheduled(Date.now()) : null;
function tick() {
  return enqueue(async()=>{
    const now=Date.now(); let changed=false;
    for(const [target,i] of invites)if(now>=i.expires){invites.delete(target);changed=true;}
    if(community.tick(now))changed=true;
    if(tables.tick(now))changed=true;
    if(chess.tick(now))changed=true;
    if (new Date(now).getUTCHours()!==hour) { hour=new Date(now).getUTCHours(); changed=true; }
    for (const [id,m] of members) {
      if (now-m.accounted >= 60000) await accountTime(id,m,now);
      if (now-m.seen > 70000) { m.socket.disconnect(true); changed=true; }
      if ((typingUntil.get(id) ?? Infinity)<now) { m.person.typing=false; typingUntil.delete(id); changed=true; }
    }
    const previousVoteCount=engine.voteCount();
    const previousActivity=engine.current?.id;
    engine.reconcile(active(),now);
    if (previousActivity!==engine.current?.id || previousVoteCount!==engine.voteCount()) changed=true;
    for (let i=topics.length-1;i>=0;i--) if (topics[i].author && now-topics[i].created>7200000) { topics.splice(i,1); changed=true; }
    const result = engine.tick(now);
    if (result) { await store.result(result.id,result.type,result.start,result.end,result.result); changed=true; }
    if (engine.current || previousActivity!==undefined || (engine.cooldownUntil>now-1000 && engine.cooldownUntil<=now)) changed=true;
    if (scheduled && now>=scheduled) {
      if (active().size>=2) engine.start(scheduledType as ActivityType,now);
      scheduled=nextScheduled(now); changed=true;
    }
    if (utcDay(now)!==day) {
      const today=utcDay(now);
      await store.archive(today); await refreshWorld(today);
      await community.rollover(today);
      for(const id of members.keys())await community.visit(id);
      day=today;changed=true;
    }
    if (now-lastMaintenance>3600000) {
      await store.prune(); channelMessages={general:await store.messages("general"),adult:await store.messages("adult")}; rate.prune(); lastMaintenance=now;
    }
    if (changed) broadcast();
  });
}

function notifySocial(ids:string[]) {for(const id of new Set(ids))members.get(id)?.socket.emit("social:changed");}
return {
  active, connect, tick, enqueue, nicknameFor, notifySocial,
  async refreshBlocks(id:string) {
    const blocks=new Set(await store.blocks(id));
    const m=members.get(id);
    if(m)m.blocks=blocks;
    for(const [other,guest] of members)if(!blocks.has(other))guest.blockedBy.delete(id);
    for(const t of blocks)blockPair(id,t);
    broadcast();
  },
  memberCount: () => members.size,
  available: (id?: string | null) => members.size < capacity || (!!id && members.has(id)),
  hasMember: (id: string) => members.has(id),
  disconnect: (id:string) => {
    tables.leave(id);
    invites.delete(id);
    for(const [target,i] of invites)if(i.from===id)invites.delete(target);
    members.get(id)?.socket.disconnect(true);
    broadcast();
  },
  async removeMessage(id:string) { await store.removeMessage(id); tables.remove(id); channelMessages.general=channelMessages.general.filter(m=>m.id!==id);channelMessages.adult=channelMessages.adult.filter(m=>m.id!==id);broadcast(); },
  async refreshNotes() { await community.refreshNotes(); broadcast(); },
  async shutdown() { await enqueue(async()=>{for(const [id,m] of members) await accountTime(id,m,Date.now());}); }
};
}
