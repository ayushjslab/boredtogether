import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { io, type Socket } from "socket.io-client";
const port=process.env.TEST_PORT || "43659", base="http://127.0.0.1:"+port;
test("live room synchronizes independent guests and enforces actions",{timeout:120000},async()=>{
 const child=spawn(process.execPath,["--import","tsx","server/index.ts"],{env:{...process.env,PORT:port,NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",SESSION_SECRET:"test-secret-".repeat(5),DATABASE_URL:"",PUBLIC_ORIGIN:"",ADMIN_TOKEN:"admin-test-".repeat(5)},stdio:["ignore","pipe","pipe"]});
 let logs="";child.stdout.on("data",b=>logs+=b);child.stderr.on("data",b=>logs+=b);
 const sockets:Socket[]=[];
 const wait=async(fn:()=>boolean,ms=15000)=>{const end=Date.now()+ms;while(!fn()){if(Date.now()>end)throw Error("Timed out: "+logs.slice(-1500));await new Promise(r=>setTimeout(r,50));}};
 const emit=(s:Socket,event:string,...args:unknown[])=>new Promise<{ok:boolean;error?:string}>((resolve,reject)=>{
  s.timeout(8000).emit(event,...args,(err:Error|null,r:{ok:boolean;error?:string})=>err?reject(err):resolve(r));
 });
 try {
  await wait(()=>logs.includes("Bored Together listening"),45000);
  const status=await fetch(base+"/api/status").then(r=>r.json()) as {online:number};
  assert.equal(status.online,0);
  const create=async()=>{
   const r=await fetch(base+"/api/session",{method:"POST",headers:{"Content-Type":"application/json",Origin:base},body:JSON.stringify({age:true,rules:true})});
   assert.equal(r.status,200);const cookie=r.headers.get("set-cookie")!.split(";")[0];
   const guest=(await r.json() as {guest:{id:string}}).guest;
   const s=io(base,{transports:["websocket"],extraHeaders:{Cookie:cookie,Origin:base},forceNew:true,reconnection:false});
   sockets.push(s);let state:any=null;s.on("room:state",v=>state=v);
   await wait(()=>s.connected&&!!state);return {s,guest,get state(){return state;}};
  };
  const a=await create(), b=await create();
  await wait(()=>a.state.people.length===2);
  assert.equal((await emit(a.s,"chat:send",{text:"Hello from the café"})).ok,true);
  await wait(()=>b.state.messages.some((m:any)=>m.text==="Hello from the café"));
  const msg=b.state.messages.at(-1);
  assert.equal((await emit(b.s,"chat:react",{id:msg.id,emoji:"👋"})).ok,true);
  assert.equal((await emit(b.s,"report:send",{id:msg.id,reason:"Please review this"})).ok,true);
  const votes=await Promise.all([emit(a.s,"bored:toggle"),emit(b.s,"bored:toggle")]);assert.ok(votes.every(v=>v.ok));
  await wait(()=>!!a.state.activity&&!!b.state.activity);
  assert.equal(a.state.activity.id,b.state.activity.id);
  assert.equal((await emit(a.s,"activity:join")).ok,true);
  assert.equal((await emit(a.s,"activity:action",{option:0})).ok,false);
  assert.equal((await emit(a.s,"world:contribute",{x:0,y:0,type:"tree"})).ok,true);
  assert.equal((await emit(a.s,"world:contribute",{x:1,y:0,type:"tree"})).ok,false);
  assert.equal((await emit(b.s,"user:block",a.guest.id)).ok,true);
  await wait(()=>b.state.messages.length===0);
  assert.equal((await emit(a.s,"note:submit","A note for tomorrow")).ok,true);
  const unauth=await fetch(base+"/api/admin/notes");assert.equal(unauth.status,401);
  const headers={Authorization:"Bearer "+"admin-test-".repeat(5),"Content-Type":"application/json"};
  const notes=await fetch(base+"/api/admin/notes",{headers}).then(r=>r.json()) as {notes:{id:string}[]};
  assert.equal(notes.notes.length,1);
  const review=await fetch(base+"/api/admin/action",{method:"POST",headers,body:JSON.stringify({action:"approve-note",id:notes.notes[0].id})});
  assert.equal(review.status,200);await wait(()=>a.state.notes.length===1);
  const burst=await Promise.all(Array.from({length:5},(_,i)=>emit(a.s,"chat:send",{text:"Burst "+i})));
  assert.equal(burst.filter(v=>v.ok).length,4);
  b.s.disconnect();await wait(()=>a.state.people.length===1);
  b.s.connect();await wait(()=>b.s.connected && a.state.people.length===2);
  assert.ok(a.state.people.some((p:any)=>p.id===b.guest.id));
  b.s.disconnect();await wait(()=>a.state.people.length===1);
  const bad=io(base,{transports:["websocket"],extraHeaders:{Origin:base},forceNew:true,reconnection:false});sockets.push(bad);
  await new Promise<void>((resolve,reject)=>{const t=setTimeout(()=>reject(Error("No rejection")),5000);bad.once("connect_error",()=>{clearTimeout(t);resolve();});});
  assert.equal(bad.connected,false);
 } finally {for(const s of sockets)s.disconnect();child.kill("SIGTERM");}
});
