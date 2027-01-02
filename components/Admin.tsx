"use client";
import { useState } from "react";
import type { Report, Note, Feedback } from "../server/store";
type ModerationAction = "ban" | "resolve" | "remove-message" | "approve-note" | "reject-note";
export function Admin() {
 const [token,setToken]=useState(""), [reports,setReports]=useState<Report[]>([]), [notes,setNotes]=useState<Note[]>([]), [feedback,setFeedback]=useState<Feedback[]>([]), [status,setStatus]=useState(""), [busy,setBusy]=useState(false), [loaded,setLoaded]=useState(false);
 async function refresh() {
  const headers={Authorization:"Bearer "+token};
  const [r,n,f]=await Promise.all([fetch("/api/admin/reports",{headers,cache:"no-store"}),fetch("/api/admin/notes",{headers,cache:"no-store"}),fetch("/api/admin/feedback",{headers,cache:"no-store"})]);
  if(!r.ok||!n.ok||!f.ok)throw Error("Unauthorized or unavailable");
  const d=await r.json(), nd=await n.json();setReports(d.reports);setNotes(nd.notes);setFeedback((await f.json()).feedback);setLoaded(true);
  setStatus(d.reports.length+" open reports · "+nd.notes.length+" pending notes");
 }
 async function load() {
  if(busy)return;
  setBusy(true);setStatus("Loading…");
  try {await refresh();}
  catch(e){setReports([]);setNotes([]);setFeedback([]);setLoaded(false);setStatus(e instanceof Error?e.message:"Failed");}
  finally{setBusy(false);}
 }
 async function act(action:ModerationAction,id:string) {
  if(busy||!loaded)return;
  if(action==="remove-message"&&!window.confirm("Remove this message from chat? The report evidence will remain available for review."))return;
  if(action==="ban"&&!window.confirm("Suspend this guest for one hour?"))return;
  setBusy(true);setStatus("Applying moderation action…");
  try {
   const r=await fetch("/api/admin/action",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,id})});
   if(!r.ok)throw Error("Action failed");
   await refresh();
   setStatus(s=> (action==="remove-message"?"Message removed. ":action==="ban"?"Guest suspended. ":"Action completed. ")+s);
  }catch(e){setReports([]);setNotes([]);setFeedback([]);setLoaded(false);setStatus(e instanceof Error?e.message:"Failed");}
  finally{setBusy(false);}
 }
 return <main className="page-shell"><h1>Moderation</h1>
 <form className="compose" onSubmit={e=>{e.preventDefault();void load();}}><input type="password" autoComplete="off" aria-label="Admin token" placeholder="Admin token" disabled={busy} value={token} onChange={e=>{setToken(e.target.value);setLoaded(false);setReports([]);setNotes([]);setFeedback([]);setStatus("");}}/><button className="primary" disabled={busy||!token.trim()}>{busy?"Working…":"Load moderation & feedback"}</button></form>
 <p role="status">{status}</p>{loaded&&<><h2>Message reports</h2>{!reports.length&&<p>No open reports.</p>}{reports.map(r=><article className="gallery-item" key={r.id}><h3>{r.evidence.author.name}</h3><p>{r.evidence.text}</p><p>{r.evidence.source==="table"?"Table chat":r.evidence.source==="book"?"Guestbook":r.evidence.source==="notice"?"Noticeboard":r.evidence.channel==="adult"?"18+ chat":r.evidence.channel==="general"?"General chat":"Reported content"}</p><p>Reason · {r.reason}</p>
 <div className="mod-actions">{r.evidence.source!=="notice"&&r.evidence.source!=="book"&&<button className="secondary" disabled={busy} onClick={()=>void act("remove-message",r.messageId)}>Remove message</button>}<button className="secondary" disabled={busy} onClick={()=>void act("ban",r.target)}>Suspend for 1 hour</button><button className="secondary" disabled={busy} onClick={()=>void act("resolve",r.id)}>Resolve</button></div></article>)}
 <h2>Guestbook and notices</h2>{!notes.length&&<p>No pending notes.</p>}{notes.map(n=><article className="gallery-item" key={n.id}><p>{n.text}</p>
 <div className="mod-actions"><button className="secondary" disabled={busy} onClick={()=>void act("approve-note",n.id)}>Approve note</button><button className="secondary" disabled={busy} onClick={()=>void act("reject-note",n.id)}>Reject</button></div></article>)}
 <h2>Visitor feedback</h2><p>Latest 200 suggestions, retained for up to 90 days.</p>{!feedback.length&&<p>No feedback yet.</p>}{feedback.map(f=><article className="gallery-item" key={f.id}><time dateTime={new Date(f.created).toISOString()}>{new Date(f.created).toLocaleString()}</time><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{f.text}</p></article>)}</>}
 </main>;
}
