"use client";
import { useEffect, useRef, useState } from "react";
import { companionIntro, companionLimit, companionReply, normalizeMessage, type CompanionState } from "../lib/companion";

type Line = { id: number; speaker: "miso" | "you"; text: string };

function MisoIcon() {
 return <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges">
  <rect x="1" y="1" width="30" height="30" rx="7" fill="#e9dcc9"/>
  <path fill="#776083" d="M12 4h2v4h-2zM18 2h2v5h-2z"/>
  <path fill="#49354f" d="M5 10h21v3h3v8h-5v4H8v-3H5zm21 6v3h1v-3zM4 26h24v2H4z"/>
  <path fill="#b9a5e1" d="M7 12h16v10h-3v2H10v-2H7z"/>
  <path fill="#49354f" d="M10 15h2v3h-2zm8 0h2v3h-2zm-5 5h4v1h-4z"/>
 </svg>;
}

/** Always mounted while in the lounge so a public-chat detour doesn't reset conversation. */
export function Companion({open,otherGuests,onBack}:{open:boolean;otherGuests:number;onBack:()=>void}) {
 const [lines,setLines]=useState<Line[]>([{id:0,speaker:"miso",text:companionIntro}]);
 const [draft,setDraft]=useState(""), [pending,setPending]=useState(false), [done,setDone]=useState(false), [notice,setNotice]=useState("");
 const state=useRef<CompanionState>({used:new Set([companionIntro])});
 const locked=useRef(false), nextId=useRef(1), timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const history=useRef<HTMLDivElement>(null), input=useRef<HTMLInputElement>(null);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{if(open&&history.current) history.current.scrollTop=history.current.scrollHeight;},[open,lines,pending]);
 function submit(value:string) {
  const text=value.trim().slice(0,300);
  if(!text||locked.current||done)return;
  const selected=companionReply(text,state.current);
  if(!selected){setNotice("Try a different message or topic.");return;}
  locked.current=true;setDraft("");setNotice("");setPending(true);
  const used=new Set(state.current.used);used.add(selected.text);
  state.current={used,lastInput:normalizeMessage(text),topic:selected.topic,riddle:selected.riddle};
  const line:Line={id:nextId.current++,speaker:"you",text};setLines(current=>[...current,line]);
  // Respond once to a deliberate submission. No background posts or fake presence.
  timer.current=setTimeout(()=>{
   const reply:Line={id:nextId.current++,speaker:"miso",text:selected.text};
   setLines(current=>[...current,reply]);setPending(false);locked.current=false;if(selected.done || nextId.current>companionLimit*2)setDone(true);
  },500);
 }
 if(!open)return null;
 return <>
  <div className="chat-title companion-title"><div><h2>Meet Miso</h2><small>Automated café companion</small></div><MisoIcon/></div>
  <button className="companion-return" onClick={onBack}>← Public chat{otherGuests>0&&<span>{otherGuests} other {otherGuests===1?"guest":"guests"} here</span>}</button>
  <div className="message-scroll companion-history" role="log" aria-label="Companion conversation" ref={history}>
   <p className="companion-privacy">Just a local distraction. This conversation stays in this tab.</p>
   {lines.map(line=><article key={line.id} className={"companion-line "+line.speaker}>
    {line.speaker==="miso"&&<MisoIcon/>}<div><strong>{line.speaker==="miso"?"Miso":"You"}</strong><p>{line.text}</p></div>
   </article>)}
   {lines.length===1&&<div className="companion-choices">{["I'm bored","Ask me something","Tell me a joke","Give me a riddle"].map(text=><button key={text} className="secondary" onClick={()=>submit(text)}>{text}</button>)}</div>}
  </div>
  <div className="typing" role="status">{pending?"Preparing a reply…":notice}</div>
  {done?<button className="primary wide" onClick={onBack}>Back to the café</button>:<form className="chat-form companion-form" onSubmit={e=>{e.preventDefault();submit(draft);}}>
   <div className="compose"><input ref={input} aria-label="Message Miso" placeholder="Say something…" maxLength={300} value={draft} onChange={e=>setDraft(e.target.value)}/><button className="primary" disabled={!draft.trim()||pending}>Send</button></div>
  </form>}
 </>;
}
