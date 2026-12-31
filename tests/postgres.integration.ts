import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PgStore } from "../server/store";
import { utcDay, type Guest, type Message } from "../lib/protocol";
test("PostgreSQL persistence on a disposable migrated database",{skip:!process.env.TEST_DATABASE_URL},async()=>{
 const s=new PgStore(process.env.TEST_DATABASE_URL!);
 const g:Guest={id:randomUUID(),name:"Test guest",avatar:"mint",mood:"Curious"}, other:Guest={...g,id:randomUUID()};
 try {
  await s.check();await s.saveGuest(g);await s.saveGuest(other);
  assert.equal((await s.guest(g.id))?.name,g.name);
  const day=utcDay();await s.visit(g.id,day);await s.addTime(g.id,day,12);
  const m:Message={id:randomUUID(),author:g,text:"Database smoke test",created:Date.now(),replyTo:null,reactions:{}};
  await s.message(m);m.reactions["👋"]=[other.id];await s.react(m);
  assert.deepEqual((await s.messages()).find(v=>v.id===m.id)?.reactions,m.reactions);
  await s.block(g.id,other.id);assert.ok((await s.blocks(g.id)).includes(other.id));
  assert.ok(await s.place(day,g.id,{x:9,y:5,type:"tree"}));
  assert.equal(await s.place(day,g.id,{x:8,y:5,type:"house"}),false);
  const report={id:randomUUID(),reporter:other.id,target:g.id,messageId:m.id,reason:"Review test",evidence:m,created:Date.now(),status:"open"};
  await s.report(report);assert.ok((await s.reports()).some(r=>r.id===report.id));await s.resolve(report.id);
  const note={id:randomUUID(),guest:g.id,text:"A test note",status:"pending",created:Date.now()};
  await s.addNote(note);await s.reviewNote(note.id,"approved");assert.ok((await s.notes("approved")).some(n=>n.id===note.id));
  await s.ban(other.id,Date.now()+60000);assert.equal(await s.banned(other.id),true);
  assert.ok((await s.stats(day)).seconds>=12);
 } finally {await s.close();}
});
