"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Guest } from "../lib/protocol";
export function Consent({onClose,onEnter}: {onClose:()=>void;onEnter:(g:Guest)=>void}) {
 const [age,setAge]=useState(false), [rules,setRules]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current; d?.showModal(); return ()=>d?.close();},[]);
 async function enter() {
  setBusy(true); setError("");
  try {
   const r=await fetch("/api/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({age,rules})});
   const data=await r.json(); if(!r.ok) throw new Error(data.error || "Could not join");
   onEnter(data.guest);
  } catch(e) {setError(e instanceof Error?e.message:"Could not join");} finally {setBusy(false);}
 }
 return <dialog ref={dialog} className="consent-dialog" onCancel={onClose} aria-labelledby="consent-title">
  <div className="dialog-head"><span className="eyebrow">Before you enter</span><button className="icon-button" onClick={onClose} aria-label="Close">×</button></div>
  <h2 id="consent-title">Welcome to the café.</h2><p>Join as a guest. Your chat messages will be visible to everyone in the lounge.</p>
  <label className="check-line"><input type="checkbox" checked={age} onChange={e=>setAge(e.target.checked)}/> I am 18 or older.</label>
  <label className="check-line"><input type="checkbox" checked={rules} onChange={e=>setRules(e.target.checked)}/> <span>I accept the <Link href="/guidelines" target="_blank">community rules</Link>.</span></label>
  {error&&<p role="alert" className="error">{error}</p>}
  <button className="primary wide" disabled={!age||!rules||busy} onClick={enter}>{busy?"Joining…":"Enter the lounge"} <span aria-hidden>→</span></button>
  <small>Age is self-declared. No account needed.</small>
 </dialog>;
}
