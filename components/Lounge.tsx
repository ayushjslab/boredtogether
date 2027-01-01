"use client";
import { useChatComposer } from "./useChatComposer";
import { countryCodes } from "../lib/countries";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoomConnection, type RoomConnection } from "../lib/room-client";
import { avatars, moods, reactions, type Guest, type RoomState, type Ack, type ActivityType, type Avatar } from "../lib/protocol";
import { CrowdStage } from "./CrowdStage";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
import { PixelAvatar } from "./Pixel";
import { WorldGrid } from "./WorldGrid";
const activityTypes:ActivityType[]=["mystery-button","crowd-control","collective-world","room-mystery","great-divide"];
const titles=["The Mystery Button","Crowd Control","Collective World","Room vs Mystery","The Great Divide"];
export function Lounge() {
 const [guest,setGuest]=useState<Guest|null>(null), [loaded,setLoaded]=useState(false), [consent,setConsent]=useState(false);
 const [room,setRoom]=useState<RoomState|null>(null), [status,setStatus]=useState("Connecting"), [notice,setNotice]=useState("");
 const socket=useRef<RoomConnection|null>(null);
 const [unread,setUnread]=useState(false);
 const [country,setCountry]=useState("");
 const [profileOpen,setProfileOpen]=useState(false), [name,setName]=useState(""), [avatar,setAvatar]=useState<Avatar>("peach"), [mood,setMood]=useState("");
 const [topic,setTopic]=useState(""), [note,setNote]=useState("");
 const [tab,setTab]=useState<"activity"|"world"|"topics"|"guestbook">("activity"), [solo,setSolo]=useState<ActivityType>("mystery-button");
 const scroll=useRef<HTMLDivElement>(null), nearBottom=useRef(true), lastMessage=useRef("");
 const noticeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const flash=useCallback((s:string)=>{setNotice(s); if(noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current=setTimeout(()=>setNotice(""),3500);},[]);
 const { draft, reply, setReply, sending, send, typing } = useChatComposer(socket, flash);
 const connected = status === "Connected";
 useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);
 useEffect(()=>{
  let live=true;
  fetch("/api/session",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live){setGuest(d.guest);setConsent(!d.guest);}}).catch(()=>{if(live)setConsent(true);}).finally(()=>{if(live)setLoaded(true);});
  return ()=>{live=false;};
 },[]);
 useEffect(()=>{
  if(!guest?.id) return;
  const s=createRoomConnection(); socket.current=s;
  s.on("connect",()=>{setStatus("Connecting");s.emit("presence:heartbeat");});
  s.on("disconnect",()=>setStatus("Disconnected"));
  s.on("connect_error",e=>{setStatus("Connection failed");flash(e.message);});
  s.on("room:state",state=>{setRoom(state);setStatus("Connected");});
  s.on("room:notice",flash);
  s.on("avatar:gesture",d=>{if(d.from!==guest.id) flash("Someone sent "+d.emoji);});
  s.connect();
  const beat=setInterval(()=>{if(s.connected)s.emit("presence:heartbeat");},20000);
  const online=()=>{if(!s.connected)s.connect();};
  window.addEventListener("online",online);
  return ()=>{clearInterval(beat);window.removeEventListener("online",online);socket.current=null;s.disconnect();};
 },[guest?.id,flash]);
 useEffect(()=>{
  const id=room?.messages.at(-1)?.id || "";
  if(id && id!==lastMessage.current) {
   if(nearBottom.current) { if(scroll.current) scroll.current.scrollTop=scroll.current.scrollHeight; }
   else setUnread(true);
  }
  lastMessage.current=id;
 },[room?.messages]);
 function action(fn:(ack:Ack)=>void) {
  if(!socket.current?.connected) {flash("Reconnect to continue");return;}
  fn(r=>{if(!r.ok)flash(r.error || "Action failed");});
 }
 const move=useCallback((x:number,y:number)=>{const s=socket.current;if(s?.connected) s.volatile.emit("avatar:move",{x,y},()=>{});},[]);
 function openProfile() {
  const p=room?.people.find(p=>p.id===guest?.id) || guest;
  if(p){setName(p.name);setAvatar(p.avatar);setMood(p.mood);setCountry(guest?.country || "");setProfileOpen(true);}
 }
 const me=room?.people.find(p=>p.id===guest?.id);
 const typists = room?.people.filter(p => p.id !== guest?.id && p.typing).map(p => p.name) ?? [];
 if(!loaded) return <main className="page-shell"><p>Opening the café…</p></main>;
 if(!guest) return <main className="page-shell empty-lounge"><h1>Come into the café.</h1><button className="primary" onClick={()=>setConsent(true)}>Enter the lounge →</button>
  {consent&&<Consent onClose={()=>setConsent(false)} onEnter={g=>{setGuest(g);setConsent(false);}}/>}</main>;
 return <main className="lounge-shell">
  <div className="lounge-heading"><div><div className="eyebrow">The shared space</div><h1>The café lounge</h1></div>
   <div className="heading-tools"><span className="live-count"><i className={"live-dot "+(status!=="Connected"?"offline":"")}/>{connected ? (room?.people.length ?? 0)+" here" : status}</span>
   <button className="secondary" onClick={openProfile}><PixelAvatar avatar={me?.avatar || guest.avatar} size={25}/> Your guest</button></div></div>
  {!connected && status!=="Connecting" && <div className="connection-banner" role="status">Chat is paused. Your draft is still here. <button onClick={()=>socket.current?.connect()}>Reconnect</button></div>}
  {notice&&<div className="toast" role="status">{notice}</div>}
  <div className="lounge-layout">
   <section className="lounge-left" aria-label="Shared lounge">
    <div className="scene-frame"><CafeScene people={room?.people || []} self={guest.id} onMove={move} effect={room?.activity?.effect} environment={room?.environment}/></div>
    <div className="scene-tools"><span>Click the floor to move · arrow keys work too</span>
     <details><summary>Seats</summary><div className="seat-list">{Array.from({length:6},(_,i)=><button key={i} disabled={room?.people.some(p=>p.seat===i&&p.id!==guest.id)} onClick={()=>action(a=>socket.current!.emit("avatar:move",{x:.13+i*.145,y:.64,seat:i},a))}>Seat {i+1}</button>)}</div></details>
     <div className="gesture-row">{reactions.map(e=><button key={e} aria-label={"Send "+e} onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:e},a))}>{e}</button>)}</div>
    </div>
    <div className="panel-tabs" role="tablist" aria-label="Room panels">
     <button role="tab" aria-selected={tab==="activity"} onClick={()=>setTab("activity")}>Activities</button>
     <button role="tab" aria-selected={tab==="world"} onClick={()=>setTab("world")}>Daily world</button>
     <button role="tab" aria-selected={tab==="topics"} onClick={()=>setTab("topics")}>Topic wall</button>
     <button role="tab" aria-selected={tab==="guestbook"} onClick={()=>setTab("guestbook")}>Guestbook</button>
    </div>
    {tab==="activity" ? <section className="activity-panel">
     <div className="bored-row"><div><div className="eyebrow">Room pulse</div><h2>I'm bored</h2>
      <p>{room?.bored.votes || 0} / {room?.bored.required || 2} votes to start something.</p>
      <progress value={room?.bored.votes || 0} max={room?.bored.required || 2}/></div>
      <button className="primary" disabled={!room||!!room.activity||Date.now()<(room.bored.cooldownUntil || 0)||room.people.length<2} onClick={()=>action(a=>socket.current!.emit("bored:toggle",a))}>{room?.bored.voted?"Withdraw vote":"I'm bored"}</button></div>
     {room?.activity ? <div className="current-activity">
      <div className="eyebrow">{Date.now()<room.activity.starts?"Starting soon":"Now in the room"} · {Math.max(0,Math.ceil((room.activity.ends-Date.now())/1000))}s left</div><h3>{room.activity.title}</h3><p>{room.activity.description}</p>
      {room.activity.clues?.map((c,i)=><p className="clue" key={i}>Clue {i+1} · {c}</p>)}
      {room.activity.type==="crowd-control"&&<CrowdStage position={room.activity.position}/>}
      {room.activity.result ? <p className="result">{room.activity.result}</p> : !room.activity.joined ?
       <button className="secondary" onClick={()=>action(a=>socket.current!.emit("activity:join",a))}>Join activity</button> :
       room.activity.type==="collective-world" ? <WorldGrid placements={room.activity.placements || []} onPlace={p=>action(a=>socket.current!.emit("activity:action",p,a))}/> :
       <div className="option-row">{room.activity.options.map((o,i)=><button key={o} className={(room.activity?.selected===i?"selected ":"")+(room.activity?.type==="mystery-button"?"mystery-"+i:"")} disabled={Date.now()<(room.activity?.starts || 0) || (room.activity?.type==="room-mystery" && !room.activity?.revealed)}
        onClick={()=>action(a=>socket.current!.emit("activity:action",{option:i},a))}>{o}{room.activity?.votesVisible?" · "+room.activity.counts[i]:""}</button>)}</div>}
      {room.activity.result&&room.activity.type==="collective-world"&&<a className="secondary" download="collective-world.svg" href={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent((requireWorldSvg)(room.activity.placements || []))}>Save creation</a>}
      <small>Participation is optional.</small>
     </div> : room?.people.length===1 ? <div className="solo-row"><p>You're the first one here. Try a solo activity.</p>
      <select value={solo} onChange={e=>setSolo(e.target.value as ActivityType)}>{activityTypes.map((t,i)=><option key={t} value={t}>{titles[i]}</option>)}</select>
      <button className="secondary" onClick={()=>action(a=>socket.current!.emit("activity:solo",solo,a))}>Start</button></div> : null}
     {room?.nextEvent&&<p className="muted">Next scheduled event · {new Date(room.nextEvent).toLocaleString()}</p>}
     {room?.people.length===1&&!room.activity&&<div className="cold-start"><button className="secondary" onClick={async()=>{
       const url=window.location.origin+"/lounge";
       try { await navigator.clipboard.writeText(url);flash("Lounge link copied"); } catch { window.prompt("Copy the lounge link",url); }
      }}>Copy invite link</button><a href="https://neal.fun/" target="_blank" rel="noreferrer">Explore Neal.fun ↗</a><a href="https://www.zooniverse.org/" target="_blank" rel="noreferrer">Explore Zooniverse ↗</a></div>}
    </section> : tab==="guestbook" ? <section className="activity-panel"><div className="eyebrow">For future visitors</div><h2>Guestbook</h2>
      {room?.notes.length ? room.notes.map(n=><p className="clue" key={n.id}>{n.text}</p>) : <p>No approved notes yet.</p>}
      <form className="compose" onSubmit={e=>{e.preventDefault();action(a=>socket.current!.emit("note:submit",note,r=>{if(r.ok){setNote(current=>current===note?"":current);flash("Sent for moderator review");}a(r);}));}}>
       <input placeholder="Leave a short note…" aria-label="Guestbook note" maxLength={240} value={note} onChange={e=>setNote(e.target.value)}/>
       <button className="secondary" disabled={note.trim().length<5}>Submit</button>
      </form><small>Notes appear after review and remain for up to seven days.</small>
    </section> : tab==="topics" ? <section className="activity-panel"><div className="eyebrow">Conversation starters</div><h2>Topic wall</h2>
      <div className="topic-list">{room?.topics.map(t=><button key={t.id} className={t.voted?"selected":""} onClick={()=>action(a=>socket.current!.emit("topic:vote",t.id,a))}><span>{t.text}</span><b>↑ {t.votes}</b></button>)}</div>
      <form className="compose" onSubmit={e=>{e.preventDefault();action(a=>socket.current!.emit("topic:submit",topic,r=>{if(r.ok)setTopic(current=>current===topic?"":current);a(r);}));}}>
       <input placeholder="Suggest a topic…" aria-label="Suggest a topic" maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)}/><button className="secondary" disabled={topic.trim().length<5}>Post</button>
      </form><small>Topics are public and expire after two hours.</small>
    </section> : <section className="activity-panel"><div className="eyebrow">UTC daily creation</div><h2>Build today's world</h2>
      <p>Everyone can add one object per day.</p>{room&&<WorldGrid placements={room.world.placements} onPlace={p=>action(a=>socket.current!.emit("world:contribute",p,a))}/>}
    </section>}
   </section>
   <section className="chat-panel" aria-label="Public chat">
    <div className="chat-title"><h2>Public chat</h2><span className="live-count"><i className={connected ? "live-dot" : "live-dot offline"}/>{connected ? "Live" : status==="Connecting" ? "Joining…" : "Offline"}</span></div>
    <p className="chat-disclaimer">Messages are visible to everyone in the lounge.</p>
    <div className="message-scroll" role="log" aria-label="Chat history" aria-relevant="additions" ref={scroll} onScroll={()=>{const el=scroll.current;if(!el)return;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<45;if(nearBottom.current)setUnread(false);}}>
     {connected&&!room?.messages.length&&<div className="chat-empty">The chat is quiet.<br/>Say the first hello.</div>}
     {room?.messages.map(m=><article className="message" key={m.id}>
      <PixelAvatar avatar={m.author.avatar} size={30}/><div className="message-body">
       <div className="message-meta"><strong>{m.author.name}</strong><time>{new Date(m.created).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time></div>
       {m.replyTo&&<div className="reply-preview">↳ {room.messages.find(v=>v.id===m.replyTo)?.text.slice(0,65) || "Earlier message"}</div>}
       <p>{m.text.split(/(@[\p{L}\p{N}_-]+)/u).map((t,i)=>t.startsWith("@")?<b className="mention" key={i}>{t}</b>:t)}</p>
       <div className="message-actions">
        {reactions.filter(e=>m.reactions[e]?.length).map(e=><button key={e} onClick={()=>action(a=>socket.current!.emit("chat:react",{id:m.id,emoji:e},a))}>{e} {m.reactions[e].length}</button>)}
        <details><summary aria-label={"Actions for "+m.author.name}>•••</summary><div className="message-menu">
         <button onClick={event=>{
          event.currentTarget.closest("details")?.removeAttribute("open");
          setReply(m.id);
          document.getElementById("chat-message")?.focus();
         }}>Reply</button>
         {reactions.map(e=><button key={e} onClick={()=>action(a=>socket.current!.emit("chat:react",{id:m.id,emoji:e},a))}>{e}</button>)}
         {m.author.id!==guest.id&&<><button onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:"👋",target:m.author.id},a))}>Wave</button>
          <button onClick={()=>action(a=>socket.current!.emit("user:block",m.author.id,a))}>Block</button>
          <button onClick={()=>{const reason=window.prompt("Why are you reporting this message?");if(reason)action(a=>socket.current!.emit("report:send",{id:m.id,reason},a));}}>Report</button></>}
        </div></details>
       </div>
      </div>
     </article>)}
    </div>
    {unread&&<button className="unread" onClick={()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;setUnread(false);}}>New messages ↓</button>}
    <div className="typing">{connected && typists.length>0 && (typists.length>2 ? "Several guests are typing…" : typists.join(" and ")+(typists.length===1?" is":" are")+" typing…")}</div>
    <form className="chat-form" onSubmit={e=>{e.preventDefault();send();}}>
     {reply&&<div className="reply-preview">Replying to {room?.messages.find(m=>m.id===reply)?.author.name || "an earlier message"} <button type="button" aria-label="Cancel reply" onClick={()=>setReply(null)}>×</button></div>}
     <div className="compose"><input id="chat-message" aria-label="Chat message" placeholder="Write a message…" maxLength={500} value={draft} onChange={e=>typing(e.target.value)}/>
      <button className="primary" disabled={!draft.trim()||!connected||sending}>{sending?"Sending…":"Send"}</button></div>
     <select aria-label="Mention a guest" value="" onChange={e=>typing(draft+"@"+e.target.value+" ")}>
      <option value="" disabled>Mention someone</option>{room?.people.filter(p=>p.id!==guest.id).map(p=><option key={p.id} value={p.name}>{p.name}</option>)}
     </select>
    </form>
   </section>
  </div>
  {profileOpen&&<div className="modal-overlay" onClick={()=>setProfileOpen(false)}><section className="profile-modal" role="dialog" aria-modal="true" aria-label="Your guest" onClick={e=>e.stopPropagation()}>
   <div className="dialog-head"><h2>Your guest</h2><button className="icon-button" onClick={()=>setProfileOpen(false)}>×</button></div>
   <label>Nickname<input value={name} maxLength={20} onChange={e=>setName(e.target.value)}/></label>
   <div className="avatar-picker">{avatars.map(a=><button key={a} aria-label={a+" avatar"} aria-pressed={avatar===a} className={avatar===a?"selected":""} onClick={()=>setAvatar(a)}><PixelAvatar avatar={a} size={36}/></button>)}</div>
   <label>Mood<select value={mood} onChange={e=>setMood(e.target.value)}><option value="">No mood</option>{moods.map(m=><option key={m}>{m}</option>)}</select></label>
   <label>Country (optional, aggregate only)<select value={country} onChange={e=>setCountry(e.target.value)}><option value="">Prefer not to say</option>
    {countryCodes.map(c=><option key={c} value={c}>{new Intl.DisplayNames(["en"],{type:"region"}).of(c) || c}</option>)}</select></label>
   <button className="primary wide" onClick={()=>action(a=>socket.current!.emit("avatar:update",{name,avatar,mood,country},r=>{if(r.ok){setProfileOpen(false);setGuest(g=>g?{...g,country}:g);}a(r);}))}>Save guest</button>
  </section></div>}
 </main>;
}
import { worldSvg as requireWorldSvg } from "../lib/world-art";
