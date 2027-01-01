import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
const origin="http://localhost";
const bundle=resolve(".wrangler/test-build");
const persist=await mkdtemp(resolve(tmpdir(),"bored-worker-test-"));
process.chdir(bundle);
const makeRuntime=()=>new Miniflare({...convertV4MiniflareOptions({name:"boredtogether",modules:true,scriptPath:"worker.js",durableObjectsPersist:persist,compatibilityDate:"2026-12-29",compatibilityFlags:["nodejs_compat"],durableObjects:{LOUNGE:{className:"LoungeRoom",useSQLite:true}},bindings:{MAX_PARTICIPANTS:"2",SESSION_SECRET:"test-signing-secret-local-only-".repeat(2),ADMIN_TOKEN:"test-admin-secret-local-only-".repeat(2)},host:"127.0.0.1",port:Number(process.env.TEST_PORT||43659)}),resourcePersistencePath:persist});
let mf=makeRuntime();
const sockets=[];
const wait=async(fn)=>{const end=Date.now()+8000;while(Date.now()<end){const value=fn();if(value)return value;await new Promise(r=>setTimeout(r,40));}throw Error("Timed out awaiting state");};
async function guest(cookie){
 const resp=await mf.dispatchFetch(origin+"/api/session",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})},body:JSON.stringify({age:true,rules:true})});
 const body=await resp.json();assert.equal(resp.status,200,JSON.stringify(body));
 const session=resp.headers.get("set-cookie").split(";")[0];
 const upgrade=await mf.dispatchFetch(origin+"/ws",{headers:{Origin:origin,Cookie:session,Upgrade:"websocket"}});
 assert.equal(upgrade.status,101,await (upgrade.status===101?Promise.resolve(""):upgrade.text()));
 const ws=upgrade.webSocket;ws.accept();sockets.push(ws);
 const client={ws,cookie:session,id:body.guest.id,state:null,acks:new Map()};
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.event==="room:state")client.state=m.args[0];if(m.ack!==undefined)client.acks.set(m.ack,m.result);});
 await wait(()=>client.state);
 return client;
}
let seq=0;
async function emit(c,event,...args){const id=++seq;c.ws.send(JSON.stringify({event,args,id}));return wait(()=>c.acks.get(id));}
try{
  await mf.ready;
  const health=await mf.dispatchFetch(origin+"/health");assert.equal(health.status,200);
  const denied=await mf.dispatchFetch(origin+"/ws",{headers:{Origin:origin,Upgrade:"websocket"}});assert.equal(denied.status,403);
  const a=await guest(),b=await guest();
  await wait(()=>a.state?.people.length===2&&b.state?.people.length===2);
  const status=await (await mf.dispatchFetch(origin+"/api/status")).json();
  assert.deepEqual(status,{online:2,capacity:2,full:true,canJoin:false});
  const full=await mf.dispatchFetch(origin+"/api/session",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({age:true,rules:true})});
  assert.equal(full.status,503);assert.match((await full.json()).error,/full/);
  const personal=await (await mf.dispatchFetch(origin+"/api/status",{headers:{Cookie:a.cookie}})).json();
  assert.equal(personal.canJoin,true);
  assert.equal((await emit(a,"chat:send",{text:"hello from Cloudflare"})).ok,true);
  await wait(()=>b.state.messages.some(m=>m.text==="hello from Cloudflare"));
  assert.equal((await emit(a,"world:contribute",{x:1,y:1,type:"tree"})).ok,true);
  await wait(()=>b.state.world.placements.length===1);
  assert.equal((await emit(a,"world:contribute",{x:2,y:2,type:"flower"})).ok,false);
  const votes=await Promise.all([emit(a,"bored:toggle"),emit(b,"bored:toggle")]);assert(votes.every(v=>v.ok));
  await wait(()=>a.state.activity?.id===b.state.activity?.id&&a.state.activity?.id);
  const c=a.cookie;
  a.ws.close();b.ws.close();
  await mf.dispose();
  mf=makeRuntime();await mf.ready;
  const again=await guest(c);
  assert.equal(again.id,a.id);assert(again.state.messages.some(m=>m.text==="hello from Cloudflare"));assert.equal(again.state.world.placements.length,1);
  console.log("Cloudflare local runtime passed: auth, two WebSockets, chat, shared world, vote, reconnect and SQLite persistence after restart");
}finally{for(const ws of sockets){try{ws.close()}catch{}}await mf.dispose();await rm(persist,{recursive:true,force:true});}
