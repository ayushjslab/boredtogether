import test from "node:test";
import assert from "node:assert/strict";
import { SqliteStore } from "../cloudflare/store";
import type { Message } from "../lib/protocol";

const sqlite=await import("node:sqlite").catch(()=>null);
test("existing SQLite messages migrate to General without losing data",{skip:!sqlite},async()=>{
 const db=new sqlite!.DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE messages (id TEXT PRIMARY KEY, created INTEGER NOT NULL, body TEXT NOT NULL)");
  const legacy:Message={id:"old",author:{id:"guest",name:"Guest",avatar:"mint",mood:""},text:"Existing message",created:Date.now(),replyTo:null,reactions:{}};
  db.prepare("INSERT INTO messages VALUES(?,?,?)").run(legacy.id,legacy.created,JSON.stringify(legacy));
  const sql={exec(query:string,...args:(string|number|null)[]){
   if(/^\s*(SELECT|PRAGMA)/i.test(query))return {toArray:()=>db.prepare(query).all(...args)};
   if(args.length)db.prepare(query).run(...args);else db.exec(query);
   return {toArray:()=>[]};
  }};
  const store=new SqliteStore(sql as never);
  assert.equal((await store.messages("general"))[0].text,"Existing message");
  assert.deepEqual(await store.messages("adult"),[]);
  await store.message({...legacy,id:"new",text:"18+ test",channel:"adult"});
  const reopened=new SqliteStore(sql as never);
  assert.deepEqual((await reopened.messages("general")).map(m=>m.text),["Existing message"]);
  assert.deepEqual((await reopened.messages("adult")).map(m=>m.text),["18+ test"]);
 }finally{db.close();}
});
