import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signSession, readSession, cookieToken } from "../server/session";
import { RateLimiter } from "../server/rate";
import { ActivityEngine } from "../server/activities";
import { MemoryStore } from "../server/store";
import { threshold } from "../lib/protocol";
import { messageSchema, moveSchema, placementSchema, profileSchema } from "../lib/validation";
import { worldSvg } from "../lib/world-art";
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
 assert.equal(e.action("a",{x:1,y:0,type:"tree"},5001),false);
 e.join("b");assert.equal(e.action("b",{x:0,y:0,type:"house"},5001),false);
 assert.match(e.tick(e.current!.ends)!.result,/1 objects/);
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
 const w=await s.world(day);assert.deepEqual(w.placements,[{x:1,y:1,type:"tree"}]);
 assert.doesNotMatch(worldSvg(w.placements),/guest|<script/i);
});
