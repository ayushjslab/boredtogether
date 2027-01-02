"use client";
import { Friends } from "./Friends";
import { socialRequest,useFriends,type FocusContact } from "./useFriends";
import { TranslatedText, TranslationSetting } from "./TranslatedText";
import {loadGuestSession} from "../lib/device-session";
import { useChatViewport, useKeepChatBottom } from "./useChatViewport";
import { useChatComposer } from "./useChatComposer";
import { countryCodes } from "../lib/countries";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createRoomConnection, type RoomConnection } from "../lib/room-client";
import { avatars, moods, reactions, ROOM_CAPACITY, ROOM_FULL, type Guest, type RoomState, type Ack, type ActivityType, type Avatar, type Placement } from "../lib/protocol";
import { CrowdStage } from "./CrowdStage";
import { chooseUnused, icebreakers } from "../lib/icebreakers";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
import { PixelAvatar } from "./Pixel";
import { WorldGrid } from "./WorldGrid";
import { GameShelf } from "./GameShelf";
import { MiniGame } from "./MiniGame";
import { Feedback } from "./Feedback";
import { ChessTable } from "./ChessTable";
export function Lounge() {
 const [guest,setGuest]=useState<Guest|null>(null), [loaded,setLoaded]=useState(false), [consent,setConsent]=useState(false);
 const [room,setRoom]=useState<RoomState|null>(null), [status,setStatus]=useState("Connecting"), [notice,setNotice]=useState("");
 const socket=useRef<RoomConnection|null>(null);
 const [unread,setUnread]=useState(0);
 const [chatTab,setChatTab]=useState<"public"|"friends">("public"),[socialVersion,setSocialVersion]=useState(0),[friendUnread,setFriendUnread]=useState(false),[translation,setTranslation]=useState(true);
 const [focusContact,setFocusContact]=useState<FocusContact|null>(null);
 const social=useFriends(guest?.id,socialVersion);
 const socialChanged=useCallback(()=>setSocialVersion(v=>v+1),[]);
 useEffect(()=>{try{setTranslation(localStorage.getItem("bt-auto-translate")!=="off");}catch{}},[]);
 function toggleTranslation(value:boolean){setTranslation(value);try{localStorage.setItem("bt-auto-translate",value?"on":"off");}catch{}}
 function openFriends(contact:FocusContact|null=null){setFocusContact(contact);setChatTab("friends");setMobileView("chat");setFriendUnread(false);}

 const usedIcebreakers=useRef(new Set<string>());
 const [mobileView,setMobileView]=useState<"chat"|"lounge"|"activities">("chat");
 const {keyboard,compact}=useChatViewport(!!guest);
 const [roomFull,setRoomFull]=useState(false);
 const [shareLabel,setShareLabel]=useState("Invite");
 const [now,setNow]=useState(Date.now());
 const [country,setCountry]=useState("");
 const profileDialog=useRef<HTMLDialogElement>(null), reportDialog=useRef<HTMLDialogElement>(null);
 const [reportTarget,setReportTarget]=useState<{id:string;name:string}|null>(null), [reportReason,setReportReason]=useState(""), [reportError,setReportError]=useState(""), [reportBusy,setReportBusy]=useState(false);
 const [profileOpen,setProfileOpen]=useState(false), [name,setName]=useState(""), [avatar,setAvatar]=useState<Avatar>("peach"), [mood,setMood]=useState("");
 const [feedbackOpen,setFeedbackOpen]=useState(false);
 const [topic,setTopic]=useState(""), [note,setNote]=useState("");
 const [tab,setTab]=useState<"activity"|"chess"|"world"|"topics"|"guestbook">("activity");
 const scroll=useRef<HTMLDivElement>(null), nearBottom=useRef(true), lastMessage=useRef("");
 useKeepChatBottom(scroll,nearBottom,!!guest&&mobileView==="chat"&&chatTab==="public");
 const noticeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const flash=useCallback((s:string)=>{setNotice(s); if(noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current=setTimeout(()=>setNotice(""),3500);},[]);
 const { draft, reply, setReply, sending, send, typing } = useChatComposer(socket, flash);
 const connected = status === "Connected";
 useEffect(()=>{
  if(!profileOpen)return;
  const dialog=profileDialog.current;
  dialog?.showModal();
  return ()=>dialog?.close();
 },[profileOpen]);
 useEffect(()=>{
  if(!reportTarget)return;
  const dialog=reportDialog.current;
  dialog?.showModal();
  return ()=>dialog?.close();
 },[reportTarget]);
 useEffect(()=>{
   const timer=setInterval(()=>setNow(Date.now()),1000);
   return ()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
   if(mobileView==="chat" && chatTab==="public" && scroll.current && nearBottom.current){
     scroll.current.scrollTop=scroll.current.scrollHeight;setUnread(0);
   }
 },[mobileView,chatTab]);
 useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);
 useEffect(()=>{
  let live=true;
  loadGuestSession().then(g=>{if(live){setGuest(g);setConsent(!g);}}).catch(()=>{if(live)setConsent(true);}).finally(()=>{if(live)setLoaded(true);});
  return ()=>{live=false;};
 },[]);
 useEffect(()=>{
  if(!guest?.id) return;
  const s=createRoomConnection(); socket.current=s;
  s.on("connect",()=>{setStatus("Connecting");s.emit("presence:heartbeat");});
  s.on("disconnect",()=>setStatus("Disconnected"));
  s.on("connect_error",e=>{setRoomFull(e.message===ROOM_FULL);setStatus(e.message===ROOM_FULL?"Café full":"Connection failed");});
  s.on("room:state",state=>{setRoom(state);setStatus("Connected");setRoomFull(false);});
  s.on("room:notice",message=>{if(message===ROOM_FULL){setRoomFull(true);setStatus("Café full");}else flash(message);});
  s.on("social:changed",()=>{socialChanged();setFriendUnread(true);});
  s.on("avatar:gesture",d=>{if(d.from!==guest.id) flash("Someone sent "+d.emoji);});
  s.connect();
  const beat=setInterval(()=>{if(s.connected)s.emit("presence:heartbeat");},20000);
  const online=()=>{if(!s.connected)s.connect();};
  const resume=()=>{if(document.visibilityState==="visible"&&s.connected)s.emit("presence:heartbeat");};
  window.addEventListener("online",online);
  document.addEventListener("visibilitychange",resume);
  return ()=>{clearInterval(beat);window.removeEventListener("online",online);document.removeEventListener("visibilitychange",resume);socket.current=null;s.disconnect();};
 },[guest?.id,flash,socialChanged]);
 useEffect(()=>{
  const id=room?.messages.at(-1)?.id || "";
  if(id && id!==lastMessage.current) {
   if(nearBottom.current && scroll.current?.clientHeight) { scroll.current.scrollTop=scroll.current.scrollHeight; }
   else if(lastMessage.current) {const previous=room?.messages.findIndex(m=>m.id===lastMessage.current)??-1;if(previous>=0)setUnread(n=>Math.min(999,n+(room!.messages.length-previous-1)));}
  }
  lastMessage.current=id;
 },[room?.messages]);
 function action(fn:(ack:Ack)=>void) {
  if(!socket.current?.connected) {flash("Reconnect to continue");return;}
  fn(r=>{if(!r.ok)flash(r.error || "Action failed");});
 }
 function placePiece(p:Placement,ack:Ack,collective=false) {
  const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to continue"});return;}
  if(collective)s.emit("activity:action",p,ack);else s.emit("world:contribute",p,ack);
 }
 function chooseGame(type:ActivityType){
  if(room?.people.length===1)action(a=>socket.current!.emit("activity:solo",type,a));
  else action(a=>socket.current!.emit("bored:choose",type,a));
 }
 const move=useCallback((x:number,y:number)=>{const s=socket.current;if(s?.connected) s.volatile.emit("avatar:move",{x,y},()=>{});},[]);
 function openProfile() {
  const p=room?.people.find(p=>p.id===guest?.id) || guest;
  if(p){setName(p.name);setAvatar(p.avatar);setMood(p.mood);setCountry(guest?.country || "");setProfileOpen(true);}
 }
 async function invite(){
  const url=window.location.origin+"/";
  try {
    if(navigator.share) {await navigator.share({title:"Bored Together",text:"Come hang out with me",url});return;}
    await navigator.clipboard.writeText(url);setShareLabel("Copied!");setTimeout(()=>setShareLabel("Invite"),2500);flash("Invite link copied");
  } catch(e) {if(!(e instanceof DOMException && e.name==="AbortError"))window.prompt("Copy the lounge link",url);}
 }
 const me=room?.people.find(p=>p.id===guest?.id);
 const blocked=room?.blocked ?? [];
 const quiet=connected && (!room?.messages.length || now-(room.messages.at(-1)?.created ?? 0)>60000);
 function suggestTopic() {
  if(draft.trim() || !connected)return;
  const prompt=chooseUnused(icebreakers,usedIcebreakers.current);
  if(!prompt){flash("You have tried all the starters for this visit.");return;}
  usedIcebreakers.current.add(prompt);typing(prompt);
  document.getElementById("chat-message")?.focus();
 }
 const typists = room?.people.filter(p => p.id !== guest?.id && !blocked.includes(p.id) && p.typing).map(p => p.name) ?? [];
 async function addFriend(id:string){try{const existing=social.list.find(f=>f.contact.id===id);if(existing){openFriends(existing.contact);return;}await socialRequest({action:"request",target:id});await social.refresh();socialChanged();flash("Friend request sent");}catch(e){flash(e instanceof Error?e.message:"Could not add friend");}}
 function changeBlock(id:string,unblock=false) {
  action(a=>socket.current!.emit(unblock?"user:unblock":"user:block",id,r=>{
   if(r.ok){socialChanged();flash(unblock?"Guest unblocked":"Guest blocked. You can undo this in Your guest.");}
   a(r);
  }));
 }
 function showReport(id:string,name:string) {
  setReportTarget({id,name});setReportReason("");setReportError("");setReportBusy(false);
 }
 function sendReport() {
  if(!reportTarget || reportBusy || reportReason.trim().length<3)return;
  if(!socket.current?.connected){setReportError("Reconnect to submit your report.");return;}
  setReportBusy(true);setReportError("");
  socket.current.emit("report:send",{id:reportTarget.id,reason:reportReason},r=>{
   setReportBusy(false);
   if(r.ok){setReportTarget(null);flash("Report sent for review");}
   else setReportError(r.error || "Could not send the report.");
  });
 }
 if(!loaded) return <main className="page-shell"><p>Opening the café…</p></main>;
 if(!guest) return <main className="page-shell empty-lounge"><h1>Come into the café.</h1><button className="primary" onClick={()=>setConsent(true)}>Enter the lounge →</button>
  {consent&&<Consent onClose={()=>setConsent(false)} onEnter={g=>{setGuest(g);setConsent(false);}}/>}</main>;
 return <main className="lounge-shell" data-view={mobileView} data-keyboard={keyboard?"open":"closed"} data-compact={compact?"true":"false"}>
  <div className="lounge-heading"><div><h1>The café lounge</h1></div>
   <div className="heading-tools"><span className="live-count"><i className={"live-dot "+(status!=="Connected"?"offline":"")}/>{connected ? (room?.people.length ?? 0)+" / "+(room?.capacity ?? ROOM_CAPACITY)+" here" : status}</span>
   <button className="secondary invite-button" onClick={invite} aria-label="Invite a friend">{shareLabel}</button>
   <button className="secondary profile-button" onClick={openProfile} aria-label="Your guest"><PixelAvatar avatar={me?.avatar || guest.avatar} size={25}/> Your guest</button></div></div>
  {!connected && status!=="Connecting" && <div className="connection-banner" role="status">{roomFull?ROOM_FULL:"Chat is paused. Your draft is still here."} <button onClick={()=>socket.current?.connect()}>Reconnect</button></div>}
  {notice&&<div className="toast" role="status">{notice}</div>}
  <nav className="mobile-room-nav" aria-label="Room navigation">
   <button aria-pressed={mobileView==="chat"} onClick={()=>setMobileView("chat")}>Chat{unread>0&&mobileView!=="chat"&&<i className="nav-dot"/>}</button>
   <button aria-pressed={mobileView==="lounge"} onClick={()=>setMobileView("lounge")}>Lounge</button>
   <button aria-pressed={mobileView==="activities"} onClick={()=>setMobileView("activities")}>Activities{room?.activity&&!room.activity.result&&<i className="nav-dot"/>}</button>
  </nav>
  <div className="lounge-layout">
   <section className="lounge-left" aria-label="Shared lounge">
    <div className="scene-frame"><CafeScene people={room?.people || []} self={guest.id} onMove={move} effect={room?.activity?.effect} environment={room?.environment}/></div>
    <div className="scene-tools"><span>Tap the floor to move · arrow keys work too</span>
     <details><summary>Seats</summary><div className="seat-list">{Array.from({length:6},(_,i)=><button key={i} disabled={room?.people.some(p=>p.seat===i&&p.id!==guest.id)} onClick={()=>action(a=>socket.current!.emit("avatar:move",{x:.13+i*.145,y:.64,seat:i},a))}>Seat {i+1}</button>)}</div></details>
     <div className="gesture-row">{reactions.map(e=><button key={e} aria-label={"Send "+e} onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:e},a))}>{e}</button>)}</div>
    </div>
    <details className="guest-roster">
     <summary><span>Who's here</span><span>{room?.people.length ?? 0} / {room?.capacity ?? ROOM_CAPACITY} <span aria-hidden="true">⌄</span></span></summary>
     <ul>{room?.people.map(person=><li key={person.id}><PixelAvatar avatar={person.avatar} size={28}/><span>{person.name}{person.id===guest.id&&<small> · you</small>}{person.mood&&<small className="roster-mood">{person.mood}</small>}</span>{person.id!==guest.id&&<>{!blocked.includes(person.id)&&<><button className="secondary friend-roster" aria-label={social.list.some(f=>f.contact.id===person.id)?"Friend options for "+person.name:"Add "+person.name+" as friend"} onClick={()=>void addFriend(person.id)}>{social.list.some(f=>f.contact.id===person.id)?"✓":"＋"}</button><button className="secondary" aria-label={"Wave at "+person.name} onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:"👋",target:person.id},a))}>👋</button></>}<button className="secondary roster-block" aria-label={(blocked.includes(person.id)?"Unblock ":"Block ")+person.name} onClick={()=>changeBlock(person.id,blocked.includes(person.id))}>{blocked.includes(person.id)?"Unblock":"Block"}</button></>}</li>)}</ul>
    </details>
    <div className="panel-tabs" role="tablist" aria-label="Room panels">
     <button role="tab" aria-selected={tab==="activity"} onClick={()=>setTab("activity")}>Activities</button>
     <button role="tab" aria-selected={tab==="chess"} onClick={()=>setTab("chess")}>Chess</button>
     <button role="tab" aria-selected={tab==="world"} onClick={()=>setTab("world")}>Daily world</button>
     <button role="tab" aria-selected={tab==="topics"} onClick={()=>setTab("topics")}>Topic wall</button>
     <button role="tab" aria-selected={tab==="guestbook"} onClick={()=>setTab("guestbook")}>Guestbook</button>
    </div>
    {tab==="chess" ? <ChessTable game={room?.chess??null} connected={connected} now={now}
      onJoin={ack=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to play."});return;}s.emit("chess:join",ack);}}
      onLeave={ack=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to continue."});return;}s.emit("chess:leave",ack);}}
      onMove={(move,ack)=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to move."});return;}s.emit("chess:move",move,ack);}}/> : tab==="activity" ? <section className="activity-panel" id="room-activities">
     <div className="bored-row"><div><h2>I'm bored</h2>
      <p>{room?.people.length===1?"Play solo, or invite someone.":(room?.bored.votes || 0)+" / "+(room?.bored.required || 2)+" votes to start something."}</p>
      <progress value={room?.bored.votes || 0} max={room?.bored.required || 2} aria-label="Votes to start a game"/></div>
      <button className="primary" disabled={!connected||!room||!!room.activity||now<(room.bored.cooldownUntil || 0)||room.people.length<2} onClick={()=>action(a=>socket.current!.emit("bored:toggle",a))}>{room?.bored.voted?"Withdraw vote":"I'm bored"}</button></div>
     {room?.activity ? <div className="current-activity">
      <div className="game-status"><span>{room.activity.result?"Finished":now<room.activity.starts?"Starting soon":"Playing now"}</span>{!room.activity.result&&<b>{room.activity.participants??0} playing · {Math.max(0,Math.ceil((room.activity.ends-now)/1000))}s left</b>}</div>{!room.activity.result&&<progress className="world-progress" aria-label="Activity time remaining" max={Math.max(1,room.activity.ends-room.activity.starts)} value={Math.max(0,room.activity.ends-Math.max(now,room.activity.starts))}/>}<h3>{room.activity.title}</h3><p>{room.activity.description}</p>
      {room.activity.type==="room-mystery"&&<div className="mystery-clues">{[0,1,2].map(i=><p className={"clue "+(room.activity?.clues?.[i]?"":"clue-locked")} key={i}><strong>Clue {i+1}</strong> · {room.activity?.clues?.[i]??`Unlocks in ${Math.max(0,Math.ceil(((room.activity?.starts??now)+i*40000-now)/1000))}s`}</p>)}</div>}
      {room.activity.type==="crowd-control"&&<CrowdStage activity={room.activity} now={now}/>}
      {room.activity.mini&&<MiniGame activity={room.activity} now={now} connected={connected} onAction={(option,round)=>action(a=>socket.current!.emit("activity:action",{option,round,activityId:room.activity!.id},a))}/>}
      {room.activity.result ? <p className="result">{room.activity.result}</p> : !room.activity.joined ?
       <button className="secondary" onClick={()=>action(a=>socket.current!.emit("activity:join",a))}>Join activity</button> :
       room.activity.mini?null:room.activity.type==="collective-world" ? <WorldGrid key={room.activity.id} seed={room.activity.id} placements={room.activity.placements || []} remaining={room.activity.placementsRemaining??1} disabled={!connected||now<room.activity.starts} onPlace={(p,ack)=>placePiece(p,ack,true)}/> :
       <div className={"option-row game-options "+room.activity.type}>{room.activity.options.map((o,i)=><button key={o} className={(room.activity?.selected===i?"selected ":"")+(room.activity?.type==="mystery-button"?"mystery-"+i:"")} disabled={!connected||now<(room.activity?.starts || 0) || (room.activity?.type==="room-mystery" && !room.activity?.revealed)}
        onClick={()=>action(a=>socket.current!.emit("activity:action",{option:i,activityId:room.activity!.id},a))}>{room.activity?.type==="mystery-button"&&<span className="mystery-symbol" aria-hidden>?</span>}<span>{o}</span>{room.activity?.votesVisible&&<small>{room.activity.type==="great-divide"?`${Math.round((room.activity.counts[i]??0)/Math.max(1,room.activity.counts.reduce((a,b)=>a+b,0))*100)}%`:`${room.activity.counts[i]} vote${room.activity.counts[i]===1?"":"s"}`}</small>}{room.activity?.type==="great-divide"&&room.activity.votesVisible&&<progress aria-label={o+" votes"} value={room.activity.counts[i]} max={Math.max(1,room.activity.counts.reduce((a,b)=>a+b,0))}/>}</button>)}</div>}
      {room.activity.result&&room.activity.type==="great-divide"&&<div className="divide-result">{room.activity.options.map((o,i)=><div key={o}><div className="world-meta"><strong>{o}</strong><span>{room.activity!.counts[i]} votes · {Math.round(room.activity!.counts[i]/Math.max(1,room.activity!.counts.reduce((a,b)=>a+b,0))*100)}%</span></div><progress className="world-progress" value={room.activity!.counts[i]} max={Math.max(1,room.activity!.counts.reduce((a,b)=>a+b,0))}/></div>)}</div>}
      {room.activity.result&&room.activity.type==="collective-world"&&<WorldGrid seed={room.activity.id} placements={room.activity.placements||[]} readOnly/>}
     </div> : <GameShelf room={room} now={now} connected={connected} onChoose={chooseGame}/>}
     {room?.nextEvent&&<p className="muted">Next scheduled event · {new Date(room.nextEvent).toLocaleString()}</p>}
     {room?.people.length===1&&!room.activity&&<div className="cold-start"><button className="secondary" onClick={invite}>Invite a friend</button><button className="secondary" onClick={()=>setTab("world")}>Build today's world</button><button className="secondary" onClick={()=>setTab("guestbook")}>Leave a note</button></div>}
    </section> : tab==="guestbook" ? <section className="activity-panel"><h2>Guestbook</h2>
      {room?.notes.length ? room.notes.map(n=><p className="clue" key={n.id}>{n.text}</p>) : <p>No approved notes yet.</p>}
      <form className="compose" onSubmit={e=>{e.preventDefault();action(a=>socket.current!.emit("note:submit",note,r=>{if(r.ok){setNote(current=>current===note?"":current);flash("Sent for moderator review");}a(r);}));}}>
       <input placeholder="Leave a short note…" aria-label="Guestbook note" maxLength={240} value={note} onChange={e=>setNote(e.target.value)}/>
       <button className="secondary" disabled={note.trim().length<5}>Submit</button>
      </form><small>Notes appear after review and remain for up to seven days.</small>
    </section> : tab==="topics" ? <section className="activity-panel"><h2>Topic wall</h2>
      <div className="topic-list">{room?.topics.map(t=><button key={t.id} className={t.voted?"selected":""} onClick={()=>action(a=>socket.current!.emit("topic:vote",t.id,a))}><span>{t.text}</span><b>↑ {t.votes}</b></button>)}</div>
      <form className="compose" onSubmit={e=>{e.preventDefault();action(a=>socket.current!.emit("topic:submit",topic,r=>{if(r.ok)setTopic(current=>current===topic?"":current);a(r);}));}}>
       <input placeholder="Suggest a topic…" aria-label="Suggest a topic" maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)}/><button className="secondary" disabled={topic.trim().length<5}>Post</button>
      </form><small>Topics are public and expire after two hours.</small>
    </section> : <section className="activity-panel"><h2>Build today's world</h2>
      <p>Add one piece to the shared world each day. It resets at midnight UTC.</p>{room&&<WorldGrid key={room.world.date} seed={room.world.date} placements={room.world.placements} remaining={room.world.contributed?0:1} daily disabled={!connected} onPlace={(p,ack)=>placePiece(p,ack)}/>}
    </section>}
   </section>
   <section className="chat-panel" aria-label={chatTab==="public"?"Public chat":"Friends and private chat"}>
    <div className="chat-switch" role="tablist" aria-label="Chat conversations"><button role="tab" aria-selected={chatTab==="public"} onClick={()=>setChatTab("public")}>Public chat</button><button role="tab" aria-selected={chatTab==="friends"} onClick={()=>openFriends()}>Friends {friendUnread&&chatTab!=="friends"&&<i className="nav-dot"/>}</button></div>
    {chatTab==="friends"?<Friends guest={guest} version={socialVersion} translation={translation} onBack={()=>setChatTab("public")} onChange={socialChanged} people={room?.people??[]} blocked={blocked} focus={focusContact} social={social}/>:<>
    <div className="chat-title"><h2 className="sr-only">Public chat</h2><button className="feedback-trigger" onClick={()=>setFeedbackOpen(true)}>What should we improve?</button><span className="live-count"><i className={connected ? "live-dot" : "live-dot offline"}/>{connected ? "Live" : status==="Connecting" ? "Joining…" : "Offline"}</span></div>
    <p className="chat-disclaimer">Messages are visible to everyone in the lounge.</p><TranslationSetting enabled={translation} onChange={toggleTranslation}/>
    {room?.chess?.status==="waiting"&&!room.chess.me&&room.chess.white?.connected&&room.chess.white.name!=="Blocked guest"&&<button className="activity-invite" onClick={()=>{setTab("chess");setMobileView("activities");requestAnimationFrame(()=>document.getElementById("chess-table")?.scrollIntoView({block:"nearest"}));}}><span>♟ {room.chess.white.name} wants to play chess</span><strong>Join →</strong></button>}
    {room?.activity&&!room.activity.result&&<button className="activity-invite" onClick={()=>{setTab("activity");setMobileView("activities");requestAnimationFrame(()=>document.getElementById("room-activities")?.scrollIntoView({block:"nearest"}));}}><span>✦ {room.activity.title}</span><strong>View game →</strong></button>}
    {quiet&&<div className="chat-starters">
     <button onClick={suggestTopic} disabled={!!draft.trim()} title="Fill your draft with a conversation starter">✦ Topic idea</button>
    </div>}
    <div className="message-scroll" role="log" aria-label="Chat history" aria-relevant="additions" ref={scroll} onScroll={()=>{const el=scroll.current;if(!el)return;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<45;if(nearBottom.current)setUnread(0);}}>
     {connected&&!room?.messages.length&&<div className="chat-empty"><PixelAvatar avatar="lilac" size={42}/><strong>{room?.people.length===1?"You have the café to yourself.":"The chat is quiet."}</strong><span>Say hello, or invite someone to hang out.</span><button className="secondary" onClick={invite}>Invite a friend</button></div>}
     {room?.messages.map((m,index)=>{
      const previous=room.messages[index-1],own=m.author.id===guest.id;
      const date=new Date(m.created),day=date.toDateString(),newDay=!previous||new Date(previous.created).toDateString()!==day;
      const grouped=!newDay&&previous?.author.id===m.author.id&&m.created-previous.created<120000;
      const quote=room.messages.find(v=>v.id===m.replyTo);
      const time=date.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
      return <Fragment key={m.id}>
      {newDay&&<div className="chat-day"><span>{day===new Date(now).toDateString()?"Today":date.toLocaleDateString([],{month:"short",day:"numeric",year:date.getFullYear()===new Date(now).getFullYear()?undefined:"numeric"})}</span></div>}
      <article id={"chat-"+m.id} className={"message"+(grouped?" grouped":"")+(own?" own-message":"")} aria-label={m.author.name+" at "+time}>
       {grouped?<span className="message-avatar-gap" aria-hidden/>:<PixelAvatar avatar={m.author.avatar} size={32}/>}
       <div className="message-body">
        {!grouped&&<div className="message-meta">{own?<strong>{m.author.name} <span className="you-label">· you</span></strong>:<button className="message-person" title="View friend options" aria-label={"Friend options for "+m.author.name} onClick={()=>openFriends(m.author)}>{m.author.name}</button>}<time dateTime={date.toISOString()}>{time}</time></div>}
        {m.replyTo&&<button className="reply-preview quote-link" disabled={!quote} onClick={()=>document.getElementById("chat-"+m.replyTo)?.scrollIntoView({block:"nearest"})}>↳ {quote?quote.author.name+": "+quote.text.slice(0,90):"Earlier message"}</button>}
        <TranslatedText text={m.text} enabled={translation&&!own}/>
        {reactions.some(e=>m.reactions[e]?.length>0)&&<div className="message-actions">{reactions.filter(e=>m.reactions[e]?.length).map(e=><button key={e} aria-pressed={m.reactions[e].includes(guest.id)} onClick={()=>action(a=>socket.current!.emit("chat:react",{id:m.id,emoji:e},a))}>{e} {m.reactions[e].length}</button>)}</div>}
       </div>
       <details className="message-tools"><summary aria-label={"Actions for "+m.author.name} title={time}>···</summary><div className="message-menu">
        <button onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");setReply(m.id);document.getElementById("chat-message")?.focus();}}>Reply</button>
        {reactions.map(e=><button aria-label={"React "+e} key={e} onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");action(a=>socket.current!.emit("chat:react",{id:m.id,emoji:e},a));}}>{e}</button>)}
        {!own&&<><button onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");void addFriend(m.author.id);}}>{social.list.some(f=>f.contact.id===m.author.id)?"Friend options":"Add friend"}</button><button onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");action(a=>socket.current!.emit("avatar:gesture",{emoji:"👋",target:m.author.id},a));}}>Wave</button>
         <button onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");changeBlock(m.author.id);}}>Block</button>
         <button className="report-action" onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");showReport(m.id,m.author.name);}}>Report</button></>}
       </div></details>
      </article></Fragment>;})}
    </div>
    {unread>0&&<button className="unread" onClick={()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;setUnread(0);}}>{unread} new message{unread===1?"":"s"} ↓</button>}
    <div className="typing">{connected && typists.length>0 && (typists.length>2 ? "Several guests are typing…" : typists.join(" and ")+(typists.length===1?" is":" are")+" typing…")}</div>
    <form className="chat-form" onSubmit={e=>{e.preventDefault();send();}}>
     {reply&&<div className="reply-preview">Replying to {room?.messages.find(m=>m.id===reply)?.author.name || "an earlier message"} <button type="button" aria-label="Cancel reply" onClick={()=>setReply(null)}>×</button></div>}
     <div className="compose"><input id="chat-message" inputMode="text" enterKeyHint="send" autoComplete="off" aria-label="Chat message" placeholder="Write a message…" maxLength={500} value={draft} onChange={e=>typing(e.target.value)}/>
      <button className="primary" onPointerDown={e=>{if(document.activeElement===document.getElementById("chat-message"))e.preventDefault();}} disabled={!draft.trim()||!connected||sending}>{sending?"Sending…":"Send"}</button>
     {room?.people.some(p=>p.id!==guest.id&&!blocked.includes(p.id))&&<select className="mention-select" title="Mention someone" aria-label="Mention a guest" value="" onChange={e=>typing(draft+"@"+e.target.value+" ")}>
      <option value="" disabled>@</option>{room?.people.filter(p=>p.id!==guest.id&&!blocked.includes(p.id)).map(p=><option key={p.id} value={p.name}>{p.name}</option>)}
     </select>}</div>
    </form>
    </>}
   </section>
  </div>
  {profileOpen&&<dialog ref={profileDialog} className="profile-modal" aria-label="Your guest" onCancel={()=>setProfileOpen(false)}>
   <div className="dialog-head"><h2>Your guest</h2><button className="icon-button" aria-label="Close guest settings" onClick={()=>setProfileOpen(false)}>×</button></div>
   <label>Nickname<input value={name} readOnly/></label><small>Your permanent name is remembered in this browser.</small><TranslationSetting enabled={translation} onChange={toggleTranslation}/>
   <div className="avatar-picker">{avatars.map(a=><button key={a} aria-label={a+" avatar"} aria-pressed={avatar===a} className={avatar===a?"selected":""} onClick={()=>setAvatar(a)}><PixelAvatar avatar={a} size={36}/></button>)}</div>
   <label>Mood<select value={mood} onChange={e=>setMood(e.target.value)}><option value="">No mood</option>{moods.map(m=><option key={m}>{m}</option>)}</select></label>
   <label>Country (optional, aggregate only)<select value={country} onChange={e=>setCountry(e.target.value)}><option value="">Prefer not to say</option>
    {countryCodes.map(c=><option key={c} value={c}>{new Intl.DisplayNames(["en"],{type:"region"}).of(c) || c}</option>)}</select></label>
   {blocked.length>0&&<details className="blocked-list"><summary>Blocked guests ({blocked.length})</summary><ul>{blocked.map(id=><li key={id}><span>{room?.people.find(p=>p.id===id)?.name || "Previous guest · "+id.slice(-6)}</span><button className="secondary" disabled={!connected} onClick={()=>changeBlock(id,true)}>Unblock</button></li>)}</ul></details>}
   <button type="button" className="feedback-trigger" onClick={()=>{setProfileOpen(false);setFeedbackOpen(true);}}>Share feedback</button>
   <button className="primary wide" disabled={!connected} onClick={()=>action(a=>socket.current!.emit("avatar:update",{name,avatar,mood,country},r=>{if(r.ok){setProfileOpen(false);setGuest(g=>g?{...g,name,avatar,mood,country}:g);}a(r);}))}>Save guest</button>
   {notice&&<p role="status" className="error">{notice}</p>}
  </dialog>}
  {feedbackOpen&&<Feedback connected={connected} onClose={()=>setFeedbackOpen(false)} onSubmit={(text,ack)=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to send your feedback."});return;}s.emit("feedback:submit",text,ack);}}/>}
  {reportTarget&&<dialog ref={reportDialog} className="profile-modal report-dialog" aria-labelledby="report-title" onCancel={event=>{if(reportBusy)event.preventDefault();else setReportTarget(null);}}>
   <div className="dialog-head"><h2 id="report-title">Report a message</h2><button className="icon-button" aria-label="Close report" disabled={reportBusy} onClick={()=>setReportTarget(null)}>×</button></div>
   <p>Reporting {reportTarget.name}'s message sends it to the café moderator for review.</p>
   <form onSubmit={event=>{event.preventDefault();sendReport();}}>
    <label>What happened?<textarea aria-label="Report reason" rows={4} minLength={3} maxLength={300} required value={reportReason} onChange={event=>setReportReason(event.target.value)} placeholder="Harassment, spam, or another violation…"/></label>
    {reportError&&<p role="alert" className="error">{reportError}</p>}
    <button className="primary wide" disabled={reportBusy||reportReason.trim().length<3||!connected}>{reportBusy?"Sending…":"Send report"}</button>
   </form>
  </dialog>}
 </main>;
}

