import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signSession, readSession, cookieToken } from "../server/session";
import { RateLimiter } from "../server/rate";
import { ActivityEngine } from "../server/activities";
import { MemoryStore } from "../server/store";
import { threshold } from "../lib/protocol";
import { messageSchema, moveSchema, placementSchema, profileSchema } from "../lib/validation";
import { crowdLevels, crowdMove } from "../lib/crowd";
import { objects } from "../lib/protocol";
import { objectSvg, worldSvg } from "../lib/world-art";
test("signed guest sessions reject tampering, expiry and wrong secrets",()=>{
 const id=randomUUID(), secret="a".repeat(32), token=signSession(id,secret,1000);
 assert.equal(readSession(token,secret,1001),id);
 assert.equal(readSession(token,"b".repeat(32),1001),null);
 assert.equal(readSession(token+"x",secret,1001),null);
 assert.equal(readSession(token,secret,1000+365*86400000),null);
 assert.equal(cookieToken({headers:{cookie:"other=1; bt_session="+token}} as never),token);
});
test("validation bounds untrusted inputs",()=>{
 assert.equal(messageSchema.safeParse({text:"x".repeat(501)}).success,false);
 assert.equal(messageSchema.safeParse({text:"hello",replyTo:"bad"}).success,false);
 assert.equal(moveSchema.safeParse({x:Infinity,y:.6}).success,false);
 assert.equal(placementSchema.safeParse({x:10,y:0,type:"tree"}).success,false);
 assert.equal(profileSchema.safeParse({name:"<script>",avatar:"mint",mood:""}).success,false);
});
test("rate limits and reset",()=>{
 const l=new RateLimiter();assert.equal(l.allow("a",2,100,0),true);assert.equal(l.allow("a",2,100,1),true);
 assert.equal(l.allow("a",2,100,2),false);assert.equal(l.allow("a",2,100,100),true);
});
test("thresholds, withdrawal, disconnects, expiry and one atomic start",()=>{
 assert.deepEqual([0,1,2,5,10].map(threshold),[2,2,2,2,4]);
 const e=new ActivityEngine(1000,100), active=new Set(["a","b","c","d"]);
 assert.equal(e.toggle("a",active,2,0),true);
 assert.equal(e.toggle("a",active,2,1),true); assert.equal(e.voteCount(),0);
 e.toggle("a",active,2,2); e.prune(new Set(["b","c"]),3); assert.equal(e.voteCount(),0);
 e.toggle("a",active,2,4);e.prune(active,105);assert.equal(e.voteCount(),0);
 e.toggle("a",active,2,110);e.toggle("b",active,2,111);
 const id=e.current?.id; assert.ok(id);
 assert.equal(e.toggle("c",active,2,112),false); assert.equal(e.current?.id,id);
 const end=e.current!.ends;assert.ok(e.tick(end));assert.equal(e.tick(end+1),null);
 e.tick(end+12000);assert.equal(e.current,null);assert.ok(e.cooldownUntil>end);
});
test("activity actions require joining, timing and validated choices",()=>{
 const e=new ActivityEngine();assert.ok(e.start("collective-world",1000));
 assert.equal(e.action("a",{x:0,y:0,type:"tree"},5000),false);
 e.join("a");assert.equal(e.action("a",{x:0,y:0,type:"tree"},2000),false);
 assert.ok(e.action("a",{x:0,y:0,type:"tree"},5000));
 assert.ok(e.action("a",{x:1,y:0,type:"pond"},5001));
 assert.ok(e.action("a",{x:2,y:0,type:"lantern"},5002));
 assert.equal(e.view("a",5003)?.placementsRemaining,0);
 assert.equal(e.action("a",{x:3,y:0,type:"tree"},5003),false);
 e.leave("a");e.join("a");assert.equal(e.action("a",{x:4,y:0,type:"tree"},5004),false);
 e.join("b");assert.equal(e.action("b",{x:0,y:0,type:"house"},5001),false);
 assert.match(e.tick(e.current!.ends)!.result,/3 objects/);
});
test("mystery clues unlock over time and divide hides results before voting",()=>{
 const e=new ActivityEngine(); e.start("room-mystery",0);e.join("a");
 assert.equal(e.view("a",4000)?.clues?.length,1);
 assert.equal(e.action("a",{option:0},5000),false);
 assert.ok(e.action("a",{option:0},84000));
 const end=e.current!.ends;e.tick(end);e.tick(end+12000);
 e.start("great-divide",end+43000);e.join("a");
 assert.equal(e.view("a",end+47000)?.votesVisible,false);
 assert.ok(e.action("a",{option:1},end+47000));
 assert.equal(e.view("a",end+47001)?.votesVisible,true);
});
test("daily placements enforce guest and cell uniqueness, archives omit identities",async()=>{
 const s=new MemoryStore(), day="2026-01-01";
 assert.ok(await s.place(day,"a",{x:1,y:1,type:"tree"}));
 assert.equal(await s.place(day,"a",{x:2,y:1,type:"house"}),false);
 assert.equal(await s.place(day,"b",{x:1,y:1,type:"house"}),false);
 await s.archive("2026-01-02");assert.deepEqual(await s.gallery(),[day]);
 assert.deepEqual(await s.worldContributors(day),["a"]);
 const w=await s.world(day);assert.deepEqual(w.placements,[{x:1,y:1,type:"tree"}]);
 assert.doesNotMatch(worldSvg(w.placements),/guest|<script/i);
});

test("all crowd levels are solvable, require a key, and reject walking into the crate",()=>{
 for(let level=0;level<crowdLevels.length;level++){
  const l=crowdLevels[level];let s={level,position:0,key:false,escaped:false,feedback:""};
  assert.equal(crowdMove({...s,position:7},3).escaped,false);
  assert.equal(crowdMove({...s,position:l.hurdle-1},1).position,l.hurdle-1);
  while(s.position<7){if(s.position===l.key&&!s.key)s=crowdMove(s,3);s=crowdMove(s,s.position+1===l.hurdle?2:1);}
  assert.ok(s.key);assert.ok(crowdMove(s,3).escaped);
 }
});
test("crowd rounds apply majority once, handle late votes and complete early",()=>{
 const e=new ActivityEngine(100);e.start("crowd-control",0);
 const r=e.current!;e.join("a");e.join("b");e.join("c");
 const level=crowdLevels[r.crowd.level];let now=r.starts;
 e.action("a",{option:1},now);e.action("b",{option:1},now);e.action("c",{option:0},now);
 e.tick(now+=5000);assert.equal(r.crowd.position,1);e.tick(now);assert.equal(r.crowd.position,1);
 while(!r.crowd.escaped){
  const pos=Number(r.crowd.position);
  const option=pos===7||pos===level.key&&!r.crowd.key?3:pos+1===level.hurdle?2:1;
  assert.ok(e.action("a",{option},now+1));const result=e.tick(now+=5000);
  if(result){assert.match(result.result,/escaped/);assert.equal(e.tick(now),null);}
  assert.ok(now<=r.starts+75000);
 }
});
test("mystery choices use distinct outcomes and abstention cannot produce an effect",()=>{
 const e=new ActivityEngine();e.start("mystery-button",0);
 assert.equal(new Set(e.current!.effects).size,3);
 const result=e.tick(e.current!.ends);assert.match(result!.result,/Nobody/);assert.equal(e.current!.effect,undefined);
});
test("divide ties report the actual split; questions don't repeat within a rotation",()=>{
 const e=new ActivityEngine(0);const seen=new Set<string>();let now=0;
 for(let i=0;i<14;i++){
  assert.ok(e.start("great-divide",now));const r=e.current!;assert.ok(!seen.has(r.description));seen.add(r.description);
  e.join("a");e.join("b");e.action("a",{option:0},r.starts);e.action("b",{option:1},r.starts);
  assert.match(e.tick(r.ends)!.result,/Perfectly divided/);now=r.ends+12000;e.tick(now);
 }
});
test("all world sprites fit the grid and export safely and deterministically",()=>{
 for(const type of objects){assert.ok(placementSchema.safeParse({x:9,y:5,type}).success);assert.match(objectSvg(type),/<svg/);}
 const p=[{x:0,y:0,type:"tree"},{x:9,y:5,type:"fountain"}] as const;
 const svg=worldSvg([...p],"2027-01-01");assert.equal(svg,worldSvg([...p],"2027-01-01"));
 assert.match(svg,/translate\(4 2\)/);assert.match(svg,/translate\(436 222\)/);
 assert.doesNotMatch(worldSvg([{x:0,y:0,type:"__proto__"} as never]),/\[object Object\]/);
});
test("solo builder allows eight distinct pieces and rejects over-limit placements",()=>{
 const e=new ActivityEngine();assert.ok(e.start("collective-world",0,true));e.join("a");
 for(let x=0;x<8;x++)assert.ok(e.action("a",{x,y:0,type:"flower"},4000));
 assert.equal(e.action("a",{x:8,y:0,type:"flower"},4000),false);
});
