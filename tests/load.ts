import { spawn } from "node:child_process";
import { io, type Socket } from "socket.io-client";
const port=process.env.TEST_PORT || "43659", base="http://127.0.0.1:"+port;
const count=Math.min(20,Math.max(2,Number(process.env.LOAD_CLIENTS || 16)));
const child=spawn(process.execPath,["--import","tsx","server/index.ts"],{env:{...process.env,PORT:port,NODE_ENV:"development",DATABASE_URL:"",PUBLIC_ORIGIN:"",SESSION_SECRET:"load-test-secret-".repeat(4),NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]});
let logs="";child.stdout.on("data",v=>logs+=v);child.stderr.on("data",v=>logs+=v);
const sockets:Socket[]=[], latencies:number[]=[]; let bytes=0, snapshots=0;
const wait=async(fn:()=>boolean)=>{const end=Date.now()+45000;while(!fn()){if(Date.now()>end)throw Error("Timeout "+logs.slice(-1000));await new Promise(r=>setTimeout(r,30));}};
function send(s:Socket,event:string,...args:unknown[]) {
 const start=performance.now();
 return new Promise<void>((resolve,reject)=>s.timeout(8000).emit(event,...args,(err:Error|null,r:{ok:boolean;error?:string})=>{
  if(err||!r?.ok)reject(err || Error(r?.error));else{latencies.push(performance.now()-start);resolve();}
 }));
}
try {
 await wait(()=>logs.includes("Bored Together listening"));
 for(let i=0;i<count;i++){
  const r=await fetch(base+"/api/session",{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({age:true,rules:true})});
  if(!r.ok)throw Error("Session HTTP "+r.status);
  const cookie=r.headers.get("set-cookie")!.split(";")[0];
  const s=io(base,{transports:["websocket"],extraHeaders:{Cookie:cookie,Origin:base},forceNew:true});
  s.on("room:state",v=>{bytes+=Buffer.byteLength(JSON.stringify(v));snapshots++;});sockets.push(s);
 }
 await wait(()=>sockets.every(s=>s.connected));
 const start=performance.now();
 await Promise.all(sockets.map((s,i)=>send(s,"chat:send",{text:"Load test message "+i})));
 for(let round=0;round<4;round++){
  await Promise.all(sockets.map((s,i)=>send(s,"avatar:move",{x:.1+((i+round)%8)*.1,y:.7})));
  await new Promise(r=>setTimeout(r,250));
 }
 await Promise.all(sockets.slice(0,16).map((s,i)=>send(s,"cafe:action",{type:"sit",table:1+i%4})));
 await new Promise(r=>setTimeout(r,300));
 latencies.sort((a,b)=>a-b);
 console.log(JSON.stringify({clients:count,acknowledgedActions:latencies.length,elapsedMs:Math.round(performance.now()-start),ackP50Ms:Math.round(latencies[Math.floor(latencies.length*.5)]),ackP95Ms:Math.round(latencies[Math.floor(latencies.length*.95)]),snapshots,approxJsonBytes:bytes},null,2));
} finally {for(const s of sockets)s.disconnect();child.kill("SIGTERM");}
