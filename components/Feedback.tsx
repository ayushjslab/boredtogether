"use client";
import { useEffect, useRef, useState } from "react";
import type { Ack } from "../lib/protocol";

export function Feedback({connected,onClose,onSubmit}:{connected:boolean;onClose:()=>void;onSubmit:(text:string,ack:Ack)=>void}) {
 const dialog=useRef<HTMLDialogElement>(null);
 const [text,setText]=useState(""), [busy,setBusy]=useState(false), [sent,setSent]=useState(false), [error,setError]=useState("");
 useEffect(()=>{const el=dialog.current;el?.showModal();return()=>el?.close();},[]);
 function submit(){
  if(busy||!connected||text.trim().length<5||text.length>500)return;
  setBusy(true);setError("");
  onSubmit(text.trim(),r=>{setBusy(false);if(r.ok){setSent(true);setText("");}else setError(r.error||"Couldn't send your feedback. Try again.");});
 }
 return <dialog ref={dialog} className="profile-modal feedback-dialog" aria-labelledby="feedback-title" onCancel={e=>{if(busy)e.preventDefault();else onClose();}}>
  <div className="dialog-head"><h2 id="feedback-title">{sent?"Thanks for your feedback!":"What should we improve?"}</h2><button type="button" className="icon-button" disabled={busy} aria-label="Close feedback" onClick={onClose}>×</button></div>
  {sent?<><p role="status">Sent to the site team.</p><button type="button" className="primary wide" onClick={onClose}>Back to the café</button></>:<form onSubmit={e=>{e.preventDefault();submit();}}>
   <label className="sr-only" htmlFor="feedback-text">Your suggestion</label>
   <textarea id="feedback-text" rows={4} minLength={5} maxLength={500} required disabled={busy} placeholder="Any ideas or bugs?" value={text} onChange={e=>setText(e.target.value)}/>
   <div className="feedback-meta"><small>Private to the site team. No personal details, please.</small><small>{text.length}/500</small></div>
   {error&&<p className="error" role="alert">{error}</p>}
   {!connected&&<p className="error" role="status">Reconnect to send your feedback.</p>}
   <button className="primary wide" disabled={!connected||busy||text.trim().length<5}>{busy?"Sending…":"Send feedback"}</button>
  </form>}
 </dialog>;
}
