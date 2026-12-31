"use client";
import { useState } from "react";
import type { Report, Note } from "../server/store";
export function Admin() {
 const [token,setToken]=useState(""), [reports,setReports]=useState<Report[]>([]), [notes,setNotes]=useState<Note[]>([]), [status,setStatus]=useState("");
 async function load() {
  try {const r=await fetch("/api/admin/reports",{headers:{Authorization:"Bearer "+token}}); if(!r.ok)throw Error("Unauthorized or unavailable");const d=await r.json();setReports(d.reports);
   const n=await fetch("/api/admin/notes",{headers:{Authorization:"Bearer "+token}}); if(!n.ok)throw Error("Could not load notes");
   const nd=await n.json();setNotes(nd.notes);setStatus(d.reports.length+" open reports · "+nd.notes.length+" pending notes");}
  catch(e){setStatus(e instanceof Error?e.message:"Failed");}
 }
 async function act(action:"ban"|"resolve"|"approve-note"|"reject-note",id:string) {
  try {const r=await fetch("/api/admin/action",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,id})});if(!r.ok)throw Error("Action failed");await load();}
  catch(e){setStatus(e instanceof Error?e.message:"Failed");}
 }
 return <main className="page-shell"><div className="eyebrow">Operator access</div><h1>Moderation</h1>
 <form className="compose" onSubmit={e=>{e.preventDefault();void load();}}><input type="password" autoComplete="off" placeholder="Admin token" value={token} onChange={e=>setToken(e.target.value)}/><button className="primary">Load reports</button></form>
 <p role="status">{status}</p>{reports.map(r=><article className="gallery-item" key={r.id}><h2>{r.evidence.author.name}</h2><p>{r.evidence.text}</p><p>Reason · {r.reason}</p>
 <button className="secondary" onClick={()=>void act("ban",r.target)}>Suspend for 1 hour</button> <button className="secondary" onClick={()=>void act("resolve",r.id)}>Resolve</button></article>)}
 {notes.map(n=><article className="gallery-item" key={n.id}><p>{n.text}</p>
 <button className="secondary" onClick={()=>void act("approve-note",n.id)}>Approve note</button> <button className="secondary" onClick={()=>void act("reject-note",n.id)}>Reject</button></article>)}
 </main>;
}
