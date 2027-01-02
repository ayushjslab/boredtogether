"use client";
import {Board,Daily,PassportCard} from "./CafeCommunity";
import {useAmbience} from "./useAmbience";
import {titles,CafeDialog,TableList,TableChat,type Panel} from "./CafeTables";
import type {SendCafe} from "../lib/cafe";
import {Armchair,BookOpen,Pin,Ticket,MessageCircleQuestion} from "lucide-react";
import { Friends } from "./Friends";
import { socialRequest,useFriends,type FocusContact } from "./useFriends";
import { TranslatedText, TranslationSetting } from "./TranslatedText";
import {loadGuestSession} from "../lib/device-session";
import { useAppViewport, useKeepChatBottom } from "./useAppViewport";
import { useChatComposer } from "./useChatComposer";
import { countryCodes } from "../lib/countries";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createRoomConnection, type RoomConnection } from "../lib/room-client";
import { avatars, moods, reactions, ROOM_CAPACITY, ROOM_FULL, type ChatChannel, type Guest, type RoomState, type Ack, type Avatar } from "../lib/protocol";
import { chooseUnused, icebreakers } from "../lib/icebreakers";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
import Link from "next/link";
import {
 ArrowUp, ChessKnight, Coffee, Heart, Lightbulb, MessageCircle, MessageSquareHeart,
 MessagesSquare, Share2, UsersRound
} from "lucide-react";
import { BrandMark, PixelAvatar } from "./Pixel";
import { Feedback } from "./Feedback";
import { ChessTable } from "./ChessTable";
import { MentionInput } from "./MentionInput";
export function Lounge() {
 const [guest,setGuest]=useState<Guest|null>(null), [loaded,setLoaded]=useState(false), [consent,setConsent]=useState(false);
 const [room,setRoom]=useState<RoomState|null>(null), [status,setStatus]=useState("Connecting"), [notice,setNotice]=useState("");
 const socket=useRef<RoomConnection|null>(null);
 const [unread,setUnread]=useState(0);
 const [chatTab,setChatTab]=useState<"public"|"friends"|"table">("public"),[socialVersion,setSocialVersion]=useState(0),[friendUnread,setFriendUnread]=useState(false),[translation,setTranslation]=useState(true);
 const [channel,setChannel]=useState<ChatChannel>("general"),[adultApproved,setAdultApproved]=useState(false),[adultOpen,setAdultOpen]=useState(false),[switching,setSwitching]=useState(false);
 const [mentionAlert,setMentionAlert]=useState<{messageId:string;from:string;channel:ChatChannel;count:number}|null>(null);
 const [focusContact,setFocusContact]=useState<FocusContact|null>(null);
 const social=useFriends(guest?.id,socialVersion);
 const socialChanged=useCallback(()=>setSocialVersion(v=>v+1),[]);
 useEffect(()=>{try{setTranslation(localStorage.getItem("bt-auto-translate")!=="off");}catch{}},[]);
 function toggleTranslation(value:boolean){setTranslation(value);try{localStorage.setItem("bt-auto-translate",value?"on":"off");}catch{}}
 function openFriends(contact:FocusContact|null=null){setFocusContact(contact);setChatTab("friends");setMobileView("chat");setFriendUnread(false);}

 const usedIcebreakers=useRef(new Set<string>());
 const [mobileView,setMobileView]=useState<"chat"|"lounge"|"activities">("chat");
 const [desktopView,setDesktopView]=useState<"lounge"|"activities"|null>(null);
 const desk = desktopView ?? (room?.chess?.status==="playing" ? "activities" : "lounge");
 function navigateRoom(view: typeof mobileView) {
  if(view==="lounge"&&room?.chess&&!room.chess.me&&room.chess.status!=="waiting"){
    const s=socket.current;if(s?.connected)s.emit("cafe:action",{type:"watch",game:room.chess.id,watching:false},()=>{});
  }
  if(view!=="chat") setDesktopView(view);
  setMobileView(view);
  window.scrollTo(0,0);
 }
 const {keyboard,compact}=useAppViewport(!!guest);
 const [roomFull,setRoomFull]=useState(false);
 const [shareLabel,setShareLabel]=useState("Invite");
 const offset=useRef(0);
 const [now,setNow]=useState(Date.now());
 const [country,setCountry]=useState("");
 const profileDialog=useRef<HTMLDialogElement>(null), reportDialog=useRef<HTMLDialogElement>(null), adultDialog=useRef<HTMLDialogElement>(null);
 const [reportTarget,setReportTarget]=useState<{id:string;name:string}|null>(null), [reportReason,setReportReason]=useState(""), [reportError,setReportError]=useState(""), [reportBusy,setReportBusy]=useState(false);
 const [profileOpen,setProfileOpen]=useState(false), [name,setName]=useState(""), [avatar,setAvatar]=useState<Avatar>("peach"), [mood,setMood]=useState("");
 const [feedbackOpen,setFeedbackOpen]=useState(false);
 const chatPosition=useRef(0);
 const scroll=useRef<HTMLDivElement>(null), nearBottom=useRef(true), lastMessage=useRef("");
 useKeepChatBottom(scroll,nearBottom,!!guest&&chatTab==="public");
 const noticeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const flash=useCallback((s:string)=>{setNotice(s); if(noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current=setTimeout(()=>setNotice(""),3500);},[]);
 const { draft, reply, setReply, sending, send, typing, markMention } = useChatComposer(socket, flash,channel);
 const [panel,setPanel]=useState<Panel|null>(null);
 const sound=useAmbience();
 const cafe=room?.cafe,seat=cafe?.seat;
 const [outgoing,setOutgoing]=useState<string|null>(null);
 useEffect(()=>{
  if(!outgoing)return;
  if(room?.chess?.status==="playing"&&room.chess.opponentId===outgoing){
    setOutgoing(null);setPanel(null);navigateRoom("activities");
    return;
  }
  const timer=setTimeout(()=>setOutgoing(null),65000);
  return()=>clearTimeout(timer);
 },[outgoing,room?.chess?.id,room?.chess?.status]);
 const [shareInvite,setShareInvite]=useState(false);
 const [shareResponse,setShareResponse]=useState(false);
 const [returning,setReturning]=useState<string|null>(null);
 const previousGuests=useRef<Set<string>|null>(null);
 useEffect(()=>{
  if(!room||!social.ready)return;
  const previous=previousGuests.current;
  previousGuests.current=new Set(room.people.map(p=>p.id));
  if(!previous)return;
  const arrival=room.people.find(p=>!previous.has(p.id)&&social.list.some(f=>f.contact.id===p.id&&f.status==="accepted"));
  if(arrival)setReturning(arrival.id);
 },[room?.people,social.ready,social.list]);
 useEffect(()=>{if(!returning)return;const timer=setTimeout(()=>setReturning(null),8000);return()=>clearTimeout(timer);},[returning]);
 useEffect(()=>setShareInvite(false),[panel]);
 useEffect(()=>setShareResponse(false),[cafe?.invite?.id]);
 const friendBack=room?.people.find(p=>p.id===returning);
 const fav=cafe?.passport?.favorite;
 const suggestion=fav!=null&&!seat&&!room?.people.some(p=>p.seat===fav);
 const utc=new Date(now).getUTCHours();
 const session=utc===0?"Midnight question":utc===18&&new Date(now).getUTCDay()===5?"Friday chess":utc===12&&new Date(now).getUTCDay()===0?"Sunday guestbook":null;
 const focusGuest=panel?.page==="guest"?room?.people.find(p=>p.id===panel.id):undefined;
 const guestTable=cafe?.tables.find(t=>focusGuest&&t.occupants.includes(focusGuest.id));
 function showGuest(id:string){
   if(id===guest?.id){setPanel(null);openProfile();return;}
   if(!room?.people.some(p=>p.id===id)){flash("This guest has left.");return;}
   setPanel({page:"guest",id});
 }
 const sendCafe:SendCafe=(data,done)=>action(ack=>socket.current!.emit("cafe:action",data,r=>{
  ack(r);if(!r.ok)return;
  if(data.type==="challenge"){setOutgoing(data.target);setPanel(null);flash("Chess invitation sent");}
  if((data.type==="watch"&&data.watching)||(data.type==="respond"&&data.accept))navigateRoom("activities");
  if(data.type==="stand"){setPanel(null);setChatTab("public");}
  done?.();
 }));
 const lastTableMessage=seat?.messages.at(-1);
 const [tableUnread,setTableUnread]=useState(false);
 const lastSeenTableMessage=useRef<string|undefined>(undefined);
 useEffect(()=>{
  if(!lastTableMessage||lastTableMessage.author.id===guest?.id||(chatTab==="table"&&(mobileView==="chat"||window.matchMedia("(min-width:961px)").matches))){lastSeenTableMessage.current=lastTableMessage?.id;setTableUnread(false);}
  else setTableUnread(lastSeenTableMessage.current!==lastTableMessage.id);
 },[lastTableMessage?.id,seat?.token,chatTab,mobileView,guest?.id]);
 const [pendingSeat,setPendingSeat]=useState<number|null>(null);
 function tableChat(){
   setPanel(null);setChatTab("table");navigateRoom("chat");
 }
 function joinChat(table:number){setPendingSeat(table);setPanel(null);}
 useEffect(()=>{
   if(pendingSeat&&seat?.table===pendingSeat){setPendingSeat(null);tableChat();}
   else if(!seat)setChatTab(t=>t==="table"?"public":t);
 },[seat?.token,pendingSeat]);
 const connected = status === "Connected";
 // During a deployment Cloudflare may briefly keep the previous room server alive.
 // Its snapshots have no channel field; that server only supports the general chat.
 const roomChannel=room?(room.channel??"general"):null;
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
 useEffect(()=>{if(!adultOpen)return;const dialog=adultDialog.current;dialog?.showModal();return()=>dialog?.close();},[adultOpen]);
 useEffect(()=>{
   const timer=setInterval(()=>setNow(Date.now()+offset.current),1000);
   return ()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
   if(chatTab==="public" && scroll.current?.clientHeight && nearBottom.current){
     scroll.current.scrollTop=scroll.current.scrollHeight;setUnread(0);
   }else if(chatTab==="public"&&scroll.current?.clientHeight){scroll.current.scrollTop=chatPosition.current;}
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
  s.on("disconnect",()=>{setStatus("Disconnected");setChannel("general");setSwitching(false);setAdultOpen(false);});
  s.on("connect_error",e=>{setRoomFull(e.message===ROOM_FULL);setStatus(e.message===ROOM_FULL?"Café full":"Connection failed");});
  s.on("room:state",state=>{if(state.cafe){offset.current=state.cafe.now-Date.now();setNow(state.cafe.now);}setRoom(state);setStatus("Connected");setRoomFull(false);});
  s.on("room:notice",message=>{if(message===ROOM_FULL){setRoomFull(true);setStatus("Café full");}else flash(message);});
  s.on("chat:mention",d=>{setMentionAlert(previous=>({...d,count:previous?.channel===d.channel?(previous.count+1):1}));flash(d.from+" mentioned you");});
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
  if(!room||roomChannel!==channel)return;
  const id=room.messages.at(-1)?.id || "";
  if(id && id!==lastMessage.current) {
   if(nearBottom.current && scroll.current?.clientHeight) { scroll.current.scrollTop=scroll.current.scrollHeight; }
   else if(lastMessage.current) {const previous=room?.messages.findIndex(m=>m.id===lastMessage.current)??-1;if(previous>=0)setUnread(n=>Math.min(999,n+(room!.messages.length-previous-1)));}
  }
  lastMessage.current=id;
 },[room?.messages,roomChannel,channel]);
 function action(fn:(ack:Ack)=>void) {
  if(!socket.current?.connected) {flash("Reconnect to continue");return;}
  fn(r=>{if(!r.ok)flash(r.error || "Action failed");});
 }
 function switchChannel(next:ChatChannel,confirmed=false){
  if(next==="adult"&&room&&!room.channel){flash("18+ chat is updating. Please try again in a moment.");return;}
  if(next==="adult"&&!adultApproved&&!confirmed){setAdultOpen(true);return;}
  if(next===channel){setChatTab("public");setAdultOpen(false);return;}
  const s=socket.current;if(!s?.connected||switching){flash("Reconnect to switch chats");return;}
  setSwitching(true);s.volatile.emit("chat:typing",false);
  s.emit("chat:switch",{channel:next,adultConsent:next==="adult"?true:undefined},r=>{
   setSwitching(false);
   if(!r.ok){flash(r.error||"Couldn't switch chats");return;}
   if(next==="adult")setAdultApproved(true);
   setAdultOpen(false);lastMessage.current="";nearBottom.current=true;setUnread(0);setChannel(next);setChatTab("public");
  });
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
 const visibleMessages=room&&roomChannel===channel?room.messages:[];
 function authorOptions(author:Guest){
  if(author.id===guest?.id){openProfile();return;}
  if(room?.people.some(p=>p.id===author.id))showGuest(author.id);
  else openFriends(author);
 }
 const quiet=connected && roomChannel===channel && (!visibleMessages.length || now-(visibleMessages.at(-1)?.created ?? 0)>60000);
 function suggestTopic() {
  if(draft.trim() || !connected)return;
  const prompt=chooseUnused(icebreakers,usedIcebreakers.current);
  if(!prompt){flash("You have tried all the starters for this visit.");return;}
  usedIcebreakers.current.add(prompt);typing(prompt);
  document.getElementById("chat-message")?.focus();
 }
 const typists = room&&roomChannel===channel ? room.people.filter(p => p.id !== guest?.id && !blocked.includes(p.id) && p.typing).map(p => p.name) : [];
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
 return <main className="lounge-shell" data-view={mobileView} data-desk={desk} data-keyboard={keyboard?"open":"closed"} data-compact={compact?"true":"false"}>
  <div className="lounge-heading"><div className="room-brand">
    <Link href="/" aria-label="Bored Together home"><BrandMark/></Link>
    <h1><span>The </span>café<span> lounge</span></h1>
   </div>
   <nav className="desktop-room-nav" aria-label="Lounge views">
    <button aria-pressed={desk==="lounge"} onClick={()=>navigateRoom("lounge")}><Coffee size={18} aria-hidden/>Lounge</button>
    <button aria-pressed={desk==="activities"} onClick={()=>navigateRoom("activities")}><ChessKnight size={18} aria-hidden/>Chess</button>
   </nav>
   <div className="heading-tools"><span className="live-count" role="status"><i className={"live-dot "+(status!=="Connected"?"offline":"")}/>{connected ? (room?.people.length ?? 0)+" / "+(room?.capacity ?? ROOM_CAPACITY)+" here" : status}</span>
   <button className="secondary invite-button" onClick={invite} aria-label="Invite a friend"><Share2 size={18} aria-hidden/><span>{shareLabel}</span></button>
   <button className="secondary profile-button" onClick={openProfile} aria-label="Your guest"><PixelAvatar avatar={me?.avatar || guest.avatar} size={25}/> Your guest</button></div></div>
  {!connected && status!=="Connecting" && <div className="connection-banner" role="status">{roomFull?ROOM_FULL:"Chat is paused. Your draft is still here."} <button onClick={()=>socket.current?.connect()}>Reconnect</button></div>}
  {!notice&&friendBack&&!cafe?.invite&&<button className="toast" onClick={()=>{setReturning(null);showGuest(friendBack.id);}}>{friendBack.name} is back in the café. Say hello →</button>}
  {cafe?.invite&&<div className="chess-invite" role="status"><strong>{cafe.invite.name} invited you to chess</strong>
   <label><input type="checkbox" checked={shareResponse} onChange={e=>setShareResponse(e.target.checked)}/> Allow spectators</label>
   <button className="primary" onClick={()=>sendCafe({type:"respond",invite:cafe.invite!.id,accept:true,share:shareResponse})}>Accept</button>
   <button className="secondary" onClick={()=>sendCafe({type:"respond",invite:cafe.invite!.id,accept:false,share:false})}>Decline</button>
  </div>}
  {notice&&!panel&&<div className="toast" role="status">{notice}</div>}
  <nav className="mobile-room-nav" aria-label="Room navigation">
   <button aria-pressed={mobileView==="chat"&&chatTab!=="friends"} onClick={()=>{if(chatTab==="friends")setChatTab("public");navigateRoom("chat");}}><MessageCircle size={21} aria-hidden/>Chat{(unread>0||mentionAlert||tableUnread)&&mobileView!=="chat"&&<i className="nav-dot"/>}</button>
   <button aria-pressed={mobileView==="lounge"} onClick={()=>navigateRoom("lounge")}><Coffee size={21} aria-hidden/>Café</button>
   <button aria-pressed={mobileView==="activities"} onClick={()=>navigateRoom("activities")}><ChessKnight size={21} aria-hidden/>Chess{room?.chess?.status==="waiting"&&!room.chess.me&&<i className="nav-dot"/>}</button>
   <button aria-pressed={mobileView==="chat"&&chatTab==="friends"} onClick={()=>openFriends()}><UsersRound size={21} aria-hidden/>Friends{friendUnread&&<i className="nav-dot"/>}</button>
  </nav>
  {panel&&cafe&&<CafeDialog title={titles[panel.page]} notice={notice} close={()=>setPanel(null)}>
   {(panel.page==="book"||panel.page==="notice")&&<Board kind={panel.page} entries={cafe[panel.page]} self={guest.id} people={room?.people??[]} send={sendCafe} flash={flash}/>}
   {panel.page==="poll"&&<Daily poll={cafe.poll} send={sendCafe} discuss={()=>{setPanel(null);navigateRoom("chat");switchChannel("general");}}/>}
   {panel.page==="passport"&&cafe.passport&&<PassportCard passport={cafe.passport} friends={social.ready?social.list.filter(f=>f.status==="accepted").length:undefined} send={sendCafe}>{sound}</PassportCard>}
   {panel.page==="cat"&&<div className="mochi-card"><div role="img" aria-label="Mochi asleep at the window"/><p aria-live="polite">{cafe.cat?.text??"Mochi is resting by the window."}</p>
    <button className="primary" disabled={!!cafe.cat} onClick={()=>sendCafe({type:"cat",wave:false})}>Pet Mochi</button>
    <button className="secondary" disabled={!!cafe.cat} onClick={()=>sendCafe({type:"cat",wave:true})}>Wave</button></div>}
   {panel.page==="tables"&&<TableList cafe={cafe} focus={panel.table} people={room?.people??[]} self={guest.id} send={sendCafe} chat={tableChat} joined={joinChat} profile={showGuest}/>}
   {panel.page==="guest"&&(focusGuest?<div className="guest-card">
    <PixelAvatar avatar={focusGuest.avatar} size={56}/><h3>{focusGuest.name}</h3>
    <p>{guestTable?"At table "+guestTable.id:(room?.chess?.opponentId===focusGuest.id||cafe.match?.players.includes(focusGuest.id))?"Playing chess":"In the café"}</p>
    {!blocked.includes(focusGuest.id)&&<>
     <button className="primary" onClick={()=>{setPanel(null);void addFriend(focusGuest.id);}}>{social.list.some(f=>f.contact.id===focusGuest.id)?"Friend options":"Add friend"}</button>
     <button className="secondary" onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:"👋",target:focusGuest.id},r=>{a(r);if(r.ok)flash("Wave sent");}))}>Wave</button>
     {guestTable&&guestTable.id!==seat?.table&&!guestTable.closed&&!guestTable.unavailable&&guestTable.occupants.length<4&&<button className="secondary" onClick={()=>sendCafe({type:"sit",table:guestTable.id},()=>joinChat(guestTable.id))}>Join table {guestTable.id}</button>}
     {!cafe.occupied&&(!room?.chess||room.chess.status==="finished")&&<>
      <button className="secondary" onClick={()=>sendCafe({type:"challenge",target:focusGuest.id,share:shareInvite})}>Challenge to chess</button>
      <label><input type="checkbox" checked={shareInvite} onChange={e=>setShareInvite(e.target.checked)}/>Allow spectators</label></>}
    </>}
    <button className="secondary" onClick={()=>{setPanel(null);changeBlock(focusGuest.id,blocked.includes(focusGuest.id));}}>{blocked.includes(focusGuest.id)?"Unblock":"Block"}</button>
   </div>:<p>This guest has left.</p>)}
  </CafeDialog>}
  <div className="lounge-layout">
   <section className="lounge-left" aria-label="Shared lounge">
    <div className="room-floor">
    <div className="scene-frame"><CafeScene people={room?.people || []} self={guest.id} onMove={move} cafe={cafe} mochi={()=>setPanel({page:"cat"})} table={table=>setPanel({page:"tables",table})} profile={showGuest} environment={utc<6||utc>=20?"night":utc<15?"day":"sunset"}/></div>
    <div className="scene-tools"><span>{seat?"Sitting at table "+seat.table:<>Tap the floor to move<span> or use the arrow keys</span></>}</span>
     <details><summary>Seats</summary><div className="seat-list">{Array.from({length:6},(_,i)=><button key={i} disabled={!!seat||room?.people.some(p=>p.seat===i&&p.id!==guest.id)} onClick={event=>{
      event.currentTarget.closest("details")?.removeAttribute("open");
      action(a=>socket.current!.emit("avatar:move",{x:.13+i*.145,y:.64,seat:i},a));
     }}>Seat {i+1}</button>)}</div></details>
     <div className="gesture-row">{reactions.map(e=><button key={e} aria-label={"Send "+e} onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:e},a))}>{e}</button>)}</div>
    </div>
    {cafe&&<div className="cafe-tools">
      <button onClick={()=>setPanel({page:"tables",table:seat?.table})}><Armchair size={18}/>Tables</button>
      <button aria-label="Guestbook" onClick={()=>setPanel({page:"book"})}><BookOpen size={18}/>Guestbook</button>
      <button onClick={()=>setPanel({page:"notice"})}><Pin size={18}/>Notices</button>
      <button onClick={()=>setPanel({page:"poll"})}><MessageCircleQuestion size={18}/>Daily</button>
      <button disabled={!cafe.passport} onClick={()=>setPanel({page:"passport"})}><Ticket size={18}/>Passport</button>
    </div>}
    {cafe&&<div className="cafe-snippets">
     {session&&<button onClick={()=>utc===18?navigateRoom("activities"):setPanel({page:utc===0?"poll":"book"})}>{session} · {utc.toString().padStart(2,"0")}:00 UTC →</button>}
     {suggestion&&<button onClick={()=>action(a=>socket.current!.emit("avatar:move",{x:.13+fav*.145,y:.64,seat:fav},a))}>Your favourite seat {fav+1} is free · Sit down →</button>}
     <button onClick={()=>setPanel({page:"book"})}><BookOpen size={16}/><span>{cafe.book.items[0]?cafe.book.items[0].name+" · "+cafe.book.items[0].text:"Leave a note for the next guest"}</span> ↗</button>
    </div>}
    <details className="guest-roster">
     <summary><span>Who's here</span><span className="guest-preview" aria-hidden="true">{room?.people.slice(0,5).map(p=><PixelAvatar key={p.id} avatar={p.avatar} size={22}/>)}</span><span>{room?.people.length ?? 0} / {room?.capacity ?? ROOM_CAPACITY} <span aria-hidden="true">⌄</span></span></summary>
     <ul>{room?.people.map(person=><li key={person.id}><button className="guest-name" onClick={()=>showGuest(person.id)}><PixelAvatar avatar={person.avatar} size={28}/><span>{person.name}{person.id===guest.id&&<small> · you</small>}{person.mood&&<small className="roster-mood">{person.mood}</small>}</span></button>{person.id!==guest.id&&<>{!blocked.includes(person.id)&&<><button className="secondary friend-roster" aria-label={social.list.some(f=>f.contact.id===person.id)?"Friend options for "+person.name:"Add "+person.name+" as friend"} onClick={()=>void addFriend(person.id)}>{social.list.some(f=>f.contact.id===person.id)?"✓":"＋"}</button><button className="secondary" aria-label={"Wave at "+person.name} onClick={()=>action(a=>socket.current!.emit("avatar:gesture",{emoji:"👋",target:person.id},a))}>👋</button></>}<button className="secondary roster-block" aria-label={(blocked.includes(person.id)?"Unblock ":"Block ")+person.name} onClick={()=>changeBlock(person.id,blocked.includes(person.id))}>{blocked.includes(person.id)?"Unblock":"Block"}</button></>}</li>)}</ul>
    </details>
    {room?.people.length===1&&<div className="invite-card">
      <h2>Room for one more</h2>
      <p>Send a friend a link to this café.</p>
      <button className="secondary" onClick={invite}><Share2 size={16} aria-hidden/>Invite a friend</button>
    </div>}
    </div>
    <ChessTable cafe={cafe} send={sendCafe} back={()=>{setDesktopView("lounge");setMobileView("lounge");}} game={room?.chess??null} connected={connected} now={now}
      onJoin={(ack,share)=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to play."});return;}setDesktopView("activities");s.emit("cafe:action",{type:"play",share,waiting:room?.chess?.status==="waiting"?room.chess.id:null},ack);}}
      onLeave={ack=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to continue."});return;}s.emit("chess:leave",ack);}}
      onMove={(move,ack)=>{const s=socket.current;if(!s?.connected){ack({ok:false,error:"Reconnect to move."});return;}s.emit("chess:move",move,ack);}}/>
   </section>
   <section className="chat-panel" aria-label={chatTab==="public"?(channel==="general"?"General chat":"18+ chat"):chatTab==="table"?"Table chat":"Friends and private chat"}>
    <div data-seated={!!seat} className="chat-switch" role="tablist" aria-label="Chat conversations">
     <button role="tab" aria-selected={chatTab==="public"&&channel==="general"} disabled={switching} onClick={()=>switchChannel("general")}><MessagesSquare size={16} aria-hidden/>General{mentionAlert?.channel==="general"&&<i className="nav-dot"/>}</button>
     <button role="tab" aria-selected={chatTab==="public"&&channel==="adult"} disabled={switching} onClick={()=>switchChannel("adult")}><Heart size={16} aria-hidden/>18+ chat{mentionAlert?.channel==="adult"&&<i className="nav-dot"/>}</button>
     {seat&&<button role="tab" aria-selected={chatTab==="table"} onClick={tableChat}>Table {seat.table}{tableUnread&&<i className="nav-dot"/>}</button>}
     <button role="tab" aria-selected={chatTab==="friends"} disabled={switching} onClick={()=>openFriends()}><UsersRound size={16} aria-hidden/>Friends {friendUnread&&chatTab!=="friends"&&<i className="nav-dot"/>}</button>
    </div>
    {chatTab==="table"&&seat&&cafe?<TableChat key={seat.token} seat={seat} table={cafe.tables[seat.table-1]} send={sendCafe} self={guest.id} translation={translation} profile={showGuest} connected={connected} flash={flash} manage={()=>setPanel({page:"tables",table:seat.table})}/>:chatTab==="friends"?<Friends profile={showGuest} guest={guest} version={socialVersion} translation={translation} onBack={()=>setChatTab("public")} onChange={socialChanged} people={room?.people??[]} blocked={blocked} focus={focusContact} social={social}/>:<>
    <div className="chat-title">
     <h2 className="sr-only">{channel==="general"?"General chat":"18+ chat"}</h2>
     <span className="live-count"><i className={connected ? "live-dot" : "live-dot offline"}/>{connected ? "Live" : status==="Connecting" ? "Joining…" : "Offline"}</span>
     <span className="public-note">Public chat</span>
     <button className="feedback-trigger" aria-label="What should we improve?" onClick={()=>setFeedbackOpen(true)}>
      <MessageSquareHeart size={16} aria-hidden/> Feedback
     </button>
    </div>
    {cafe?.match&&!room?.chess&&<button className="activity-invite" onClick={()=>sendCafe({type:"watch",game:cafe.match!.id,watching:true})}>{cafe.match.white} vs {cafe.match.black} · {cafe.match.watchers} watching · Watch live</button>}
    {room?.chess?.status==="waiting"&&!room.chess.me&&room.chess.white?.connected&&room.chess.white.name!=="Blocked guest"&&<button className="activity-invite" onClick={()=>navigateRoom("activities")}><span>♟ {room.chess.white.name} wants to play chess</span><strong>Join →</strong></button>}
    {mentionAlert?.channel===channel&&<button className="mention-alert" onClick={()=>{const el=document.getElementById("chat-"+mentionAlert.messageId);if(el){el.scrollIntoView({block:"nearest"});setMentionAlert(null);}}}>@ {mentionAlert.from} mentioned you{mentionAlert.count>1?` · ${mentionAlert.count} mentions`:""} ↓</button>}
    <div className="message-scroll" role="log" aria-label="Chat history" aria-relevant="additions" ref={scroll} onScroll={()=>{const el=scroll.current;if(!el?.clientHeight)return;chatPosition.current=el.scrollTop;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<45;if(nearBottom.current)setUnread(0);}}>
     {connected&&roomChannel===channel&&!visibleMessages.length&&<div className="chat-empty">
      <div className="empty-art" aria-hidden/>
      <h3>{room?.people.length===1?"First one here!":"The chat is quiet."}</h3>
      <span>{room?.people.length===1?"Invite a friend to join you at the café.":"Say hello or try a topic idea."}</span>
      <button className="secondary" onClick={invite}><Share2 size={16} aria-hidden/> Invite a friend</button>
     </div>}
     {visibleMessages.map((m,index)=>{
      const previous=visibleMessages[index-1],own=m.author.id===guest.id;
      const date=new Date(m.created),day=date.toDateString(),newDay=!previous||new Date(previous.created).toDateString()!==day;
      const grouped=!newDay&&previous?.author.id===m.author.id&&m.created-previous.created<120000;
      const quote=visibleMessages.find(v=>v.id===m.replyTo);
      const time=date.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
      return <Fragment key={m.id}>
      {newDay&&<div className="chat-day"><span>{day===new Date(now).toDateString()?"Today":date.toLocaleDateString([],{month:"short",day:"numeric",year:date.getFullYear()===new Date(now).getFullYear()?undefined:"numeric"})}</span></div>}
      <article id={"chat-"+m.id} className={"message"+(grouped?" grouped":"")+(own?" own-message":"")+(m.mentions?.includes(guest.id)?" mentioned-you":"")} aria-label={m.author.name+" at "+time}>
       {grouped?<span className="message-avatar-gap" aria-hidden/>:<button className="chat-avatar" aria-label={"View profile for "+m.author.name} onClick={()=>authorOptions(m.author)}><PixelAvatar avatar={m.author.avatar} size={32}/></button>}
       <div className="message-body">
        {!grouped&&<div className="message-meta">{own?<strong>{m.author.name} <span className="you-label">· you</span></strong>:<button className="message-person" title="View friend options" aria-label={"Friend options for "+m.author.name} onClick={()=>authorOptions(m.author)}>{m.author.name}</button>}<time dateTime={date.toISOString()}>{time}</time></div>}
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
    <form className="chat-form" onSubmit={e=>{e.preventDefault();if(!switching&&roomChannel===channel)send();}}>
     {reply&&<div className="reply-preview">Replying to {visibleMessages.find(m=>m.id===reply)?.author.name || "an earlier message"} <button type="button" aria-label="Cancel reply" onClick={()=>setReply(null)}>×</button></div>}
     <div className="compose">
      {quiet&&!draft.trim()&&<button type="button" className="topic-button" onClick={suggestTopic} title="Suggest a conversation starter" aria-label="Topic idea"><Lightbulb size={20} aria-hidden/></button>}
      <MentionInput key={channel} value={draft} disabled={switching||roomChannel!==channel} people={room&&roomChannel===channel?(room.mentionable??[]).filter(p=>p.id!==guest.id):[]} onChange={typing} onMention={markMention}/>
      <button className="primary" aria-label={sending?"Sending…":"Send"} onPointerDown={e=>{if(document.activeElement===document.getElementById("chat-message"))e.preventDefault();}} disabled={!draft.trim()||!connected||sending||switching||roomChannel!==channel}><ArrowUp size={22} strokeWidth={2.5} aria-hidden/></button></div>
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
   <div className="guest-links"><Link href="/guidelines">Community rules</Link><Link href="/privacy">Privacy</Link></div>
   <button type="button" className="feedback-trigger" onClick={()=>{setProfileOpen(false);setFeedbackOpen(true);}}>Share feedback</button>
   <button className="primary wide" disabled={!connected} onClick={()=>action(a=>socket.current!.emit("avatar:update",{name,avatar,mood,country},r=>{if(r.ok){setProfileOpen(false);setGuest(g=>g?{...g,name,avatar,mood,country}:g);}a(r);}))}>Save guest</button>
   {notice&&<p role="status" className="error">{notice}</p>}
  </dialog>}
  {adultOpen&&<dialog ref={adultDialog} className="profile-modal adult-dialog" aria-labelledby="adult-chat-title" onCancel={e=>{if(switching)e.preventDefault();else setAdultOpen(false);}}>
   <div className="dialog-head"><h2 id="adult-chat-title">18+ chat</h2><button className="icon-button" aria-label="Close" disabled={switching} onClick={()=>setAdultOpen(false)}>×</button></div>
   <p>This public chat may contain sexual discussion. Only adults aged 18 or older may enter. Age is self-declared and not verified.</p>
   <p>Respect boundaries. Harassment, exploitation and illegal content are not allowed.</p>
   <button className="primary wide" disabled={switching||!connected} onClick={()=>switchChannel("adult",true)}>{switching?"Opening…":"I’m 18 or older · Enter chat"}</button>
   <button className="adult-cancel" disabled={switching} onClick={()=>setAdultOpen(false)}>Cancel</button>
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

