import { Pool } from "pg";
import { loadMigrations, migrate } from "../server/migrations";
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
  const passport={days:1,last:day,games:1,favorite:3};
  await s.savePassports([[g.id,passport],[other.id,passport]]);
  assert.deepEqual(await s.passport(g.id),passport);
  assert.equal(await s.vote(day,g.id,1),true);
  assert.equal(await s.vote(day,g.id,0),false);
  assert.equal(new Map(await s.votes(day)).get(g.id),1);
  const entry={id:randomUUID(),kind:"notice" as const,name:g.name,chess:true,text:"Play chess?",guest:g.id,created:Date.now(),status:"approved"};
  await s.addNote(entry);assert.deepEqual((await s.notes("approved")).find(n=>n.id===entry.id),entry);await s.deleteNote(entry.id);
  const m:Message={id:randomUUID(),author:g,text:"Database smoke test",created:Date.now(),replyTo:null,reactions:{}};
  await s.message(m);m.reactions["👋"]=[other.id];await s.react(m);
  assert.deepEqual((await s.messages()).find(v=>v.id===m.id)?.reactions,m.reactions);
  const adult:Message={id:randomUUID(),author:g,text:"Separate channel test",channel:"adult",mentions:[other.id],created:Date.now(),replyTo:null,reactions:{}};
  await s.message(adult);
  assert.ok(!(await s.messages("general")).some(v=>v.id===adult.id));
  assert.deepEqual((await s.messages("adult")).find(v=>v.id===adult.id)?.mentions,[other.id]);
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

test("migration dry runs, racing upgrades and failed batches leave consistent history",
 {skip: !process.env.TEST_DATABASE_URL}, async () => {
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, options: "-c search_path=" + schema });
  try {
    await pool.query("CREATE SCHEMA " + schema);
    const all = await loadMigrations();
    const names = all.map(m => m.name);
    const tables = async () => (await pool.query(
      "SELECT tablename FROM pg_tables WHERE schemaname=$1", [schema]
    )).rows.map(row => row.tablename);
    assert.deepEqual(await migrate(pool, all, true), names);
    assert.deepEqual(await tables(), []);

    await migrate(pool, all.slice(0, 1));
    const results = await Promise.all([migrate(pool, all), migrate(pool, all)]);
    assert.deepEqual(results.flat(), names.slice(1));
    assert.deepEqual(await migrate(pool, all), []);
    await assert.rejects(migrate(pool, all.slice(1)), /history differs/);

    await assert.rejects(migrate(pool, [
      ...all,
      { name: "test_create", sql: "CREATE TABLE rollback_probe (id integer)" },
      { name: "test_fail", sql: "SELECT 1/0" }
    ]), { code: "22012" });
    assert.ok(!(await tables()).includes("rollback_probe"));
    assert.deepEqual(await migrate(pool, all), []);
  } finally {
    try { await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE"); }
    finally { await pool.end(); }
  }
});

test("daily summary respects UTC boundaries and hides small country groups",
 {skip: !process.env.TEST_DATABASE_URL}, async () => {
  const store = new PgStore(process.env.TEST_DATABASE_URL!);
  const day = "2002-01-02";
  const midnight = Date.parse(day + "T00:00:00Z");
  try {
    for (const offset of [-1, 0, 86_399_999, 86_400_000]) {
      const end = midnight + offset;
      await store.result(randomUUID(), "great-divide", end - 1000, end, "test");
    }
    for (const country of ["IN", "IN", "IN", "IN", "IN", "FR", undefined]) {
      const id = randomUUID();
      await store.saveGuest({ id, country, name: "Test guest", avatar: "mint", mood: "" });
      await store.visit(id, day);
      await store.addTime(id, day, 2);
    }
    assert.deepEqual(await store.stats(day), {
      visitors: 7, seconds: 14, contributions: 0, activities: 2, countries: [{ code: "IN", visitors: 5 }]
    });
  } finally {
    await store.close();
  }
});
