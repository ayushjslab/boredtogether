import type { Person } from "../lib/protocol";
import { PixelAvatar } from "./Pixel";
import { useEffect, useRef } from "react";
const stars = [[53,22],[84,43],[129,17],[162,54],[204,28],[246,16],[288,41],[334,22],[365,52],[416,15],[469,38],[505,18],[554,46],[603,24]];
function Plant({x,y}: {x:number;y:number}) {
 return <g transform={`translate(${x} ${y})`}>
  <path fill="#345b54" d="M12 32V8h4v24zm-2-12H5v-5H1V7h6v5h5v8zm6-4h5V9h5V2h5v9h-4v6H16z"/>
  <path fill="#638d70" d="M4 9h4v6H4zm15 3h5V7h4v5h-5v5h-4zm-7-8h4v10h-4z"/>
  <path fill="#a76255" d="M5 29h23v5h-3v11H9V34H5z"/><path fill="#dc9673" d="M4 28h25v5H4zm6 6h5v8h-5z"/>
 </g>;
}
function Skyline({x,y}: {x:number;y:number}) {
 return <g transform={`translate(${x} ${y})`} fill="#34314f">
  <path d="M0 40V23h9V13h13v19h8V9h10V3h13v7h6v30h8V21h13v19h9V14h14v-5h7v31h10V24h13v16z"/>
  <path fill="#d99a6d" d="M12 19h3v4h-3zm5 9h3v4h-3zm17-11h3v4h-3zm10-5h4v4h-4zm1 13h4v5h-4zm26 1h4v4h-4zm23-6h4v4h-4zm8 8h4v4h-4zm18 1h4v4h-4z"/>
 </g>;
}
export function CafeScene({people=[], self, onMove, preview=false,effect,environment="night"}: {people?:Person[];self?:string;onMove?:(x:number,y:number)=>void;preview?:boolean;effect?:number;environment?:"day"|"night"}) {
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if (preview || !onMove) return;
  const key=(e:KeyboardEvent)=>{
   if (!ref.current?.getClientRects().length || (e.target as HTMLElement)?.closest("input,textarea,select,button,dialog")) return;
   const p=people.find(v=>v.id===self); if (!p) return;
   const delta:Record<string,[number,number]>={ArrowLeft:[-.035,0],ArrowRight:[.035,0],ArrowUp:[0,-.035],ArrowDown:[0,.035],a:[-.035,0],d:[.035,0],w:[0,-.035],s:[0,.035]};
   if (delta[e.key]) { e.preventDefault(); const [dx,dy]=delta[e.key]; onMove(Math.min(.96,Math.max(.04,p.x+dx)),Math.min(.92,Math.max(.48,p.y+dy))); }
  };
  window.addEventListener("keydown",key); return ()=>window.removeEventListener("keydown",key);
 },[people,self,onMove,preview]);
 return <div className={"cafe-scene"+(preview?" scene-preview":"")} ref={ref} onClick={e=>{
  if (preview || !onMove || !ref.current || (e.target as HTMLElement).closest("button")) return;
  const r=ref.current.getBoundingClientRect(); const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
  if(y>=.48) onMove(Math.min(.96,Math.max(.04,x)),Math.min(.92,Math.max(.48,y)));
 }}>
 <svg className="cafe-art" viewBox="0 0 640 280" preserveAspectRatio="none" shapeRendering="crispEdges" aria-label="A pixel art café overlooking a city at night" role="img">
  <defs>
   <pattern id={preview?"wallp":"walll"} width="32" height="16" patternUnits="userSpaceOnUse"><path fill="#715769" d="M0 0h32v16H0z"/><path fill="#654e60" d="M0 15h32v1H0zm15-15h1v7h-1zm-15 8h32v1H0z"/></pattern>
  </defs>
  <path fill={`url(#${preview?"wallp":"walll"})`} d="M0 0h640v161H0z"/>
  <path fill="#4a374a" d="M0 0h640v8H0zm0 138h640v8H0z"/>
  <path fill="#ae7c68" d="M0 146h640v5H0z"/>
  <path fill="#c08d75" d="M0 151h640v129H0z"/>
  <path fill="#b4806c" d="M0 169h640v3H0zm0 24h640v3H0zm0 31h640v3H0zm0 39h640v4H0z"/>
  <path fill="#a87262" d="M75 151h3L20 280h-5zm99 0h3l-26 129h-5zm107 0h3l-6 129h-5zm108 0h3l19 129h-5zm100 0h3l43 129h-5zm90 0h3l57 129h-5z"/>
  <path fill="#3c3046" d="M133 12h374v117H133z"/><path fill="#d09b77" d="M138 16h364v108H138z"/>
  <path fill={environment==="day"?"#97b8c4":"#514369"} d="M144 21h352v97H144z"/>
  <path fill={environment==="day"?"#a6c2c4":"#655277"} d="M144 79h352v39H144z"/><path fill={environment==="day"?"#bbc6bd":"#7c607b"} d="M144 98h352v20H144z"/>
  {environment==="night"&&stars.filter(([x,y])=>x+95<494 && y>22 && y<70).map(([x,y],i)=><path key={i} className="twinkle" style={{animationDelay:(i%5)*.6+"s"}} fill="#f1cf9e" d={`M${x+95} ${y}h3v3h-3z`}/>)}
  <path fill="#f2d29d" d="M424 30h15v3h5v5h3v12h-3v5h-5v3h-15v-3h-5v-5h-3V38h3v-5h5z"/>
  <path fill="#d7ad88" d="M420 46h5v4h-5zm15-12h5v3h-5z"/>
  <g transform="translate(144 74)"><Skyline x={0} y={0}/></g><g transform="translate(274 68)"><Skyline x={0} y={0}/></g><g transform="translate(366 77)"><Skyline x={0} y={0}/></g>
  <path fill="#b8896d" d="M253 19h5v101h-5zm125 0h5v101h-5z"/><path fill="#e2ad80" d="M139 120h362v5H139z"/>
  <path fill="#3c3046" d="M33 32h64v58H33z"/><path fill="#d8a379" d="M36 35h58v52H36z"/><path fill="#4d455d" d="M40 39h50v44H40z"/>
  <path fill="#e0a57c" d="M45 70h8V58h7v-8h8v7h7v10h9v11H45z"/><path fill="#efca90" d="M72 45h8v8h-8z"/>
  <path fill="#3c3046" d="M548 32h58v57h-58z"/><path fill="#d8a379" d="M551 35h52v51h-52z"/><path fill="#59685d" d="M555 39h44v43h-44z"/>
  <path fill="#a7b58a" d="M562 68h7V54h5v10h7V48h5v16h7v10h-31z"/>
  {[72,568].map(x=><g key={x} transform={`translate(${x} 0)`}>
   <path fill="#3c3046" d="M-2 0h4v18h-4zM-8 15H8v4h5v8h4v5h-34v-5h4v-8h5z"/>
   <path fill="#eab780" d="M-8 20H8v5h5v4h-26v-4h5z"/><path fill="#ffe2a0" d="M-5 30H5v4H-5z"/>
  </g>)}
  {[63,149,235,321,407,493].map((x,i)=><g key={x} transform={`translate(${x-25} 116)`}>
   <path fill="#493649" d="M0 5h5V0h44v5h5v24H0z"/><path fill={i%2?"#9c6b72":"#a87578"} d="M4 6h46v15H4z"/>
   <path fill="#bb8884" d="M7 5h40v3H7z"/><path fill="#66495a" d="M-3 20h60v8H-3z"/><path fill="#4c3948" d="M3 28h5v10H3zm43 0h5v10h-5z"/>
  </g>)}
  <Plant x={5} y={104}/><Plant x={604} y={104}/>
  <g transform="translate(285 194)">
   <path fill="#644751" d="M0 4h70v7H0zm9 7h6v18H9zm47 0h6v18h-6z"/>
   <path fill="#dcaa82" d="M-4 0h78v5H-4z"/>
   <path fill="#f2d3a4" d="M14 -8h9v8h-9zm9 1h4v5h-4z"/><path fill="#8a655f" d="M15 -10h7v2h-7z"/>
   <path className="steam" fill="#e9c9ae" d="M17 -17h2v5h-2zm3-5h2v4h-2z"/>
   <path fill="#698471" d="M42 -8h9v8h-9z"/><path fill="#86a17d" d="M44 -13h5v6h-5z"/>
  </g>
  <Plant x={35} y={210}/><Plant x={568} y={211}/>
  <path fill="#9e7267" d="M183 250h91v4h-91zm211-17h42v3h-42z"/>
 </svg>
 {effect!==undefined&&<div className={"scene-effect effect-"+effect} aria-hidden="true">
  {(effect===0||effect===4)&&Array.from({length:18},(_,i)=><span key={i} style={{left:((i*37)%97)+"%",top:((i*23)%82)+"%",animationDelay:(i%5)*.2+"s"}}>✦</span>)}
  {effect===5&&Array.from({length:8},(_,i)=><span key={i} style={{left:(i*13+3)+"%",top:(12+i%3*17)+"%",animationDelay:(i%4)*.3+"s"}}>▣</span>)}
  {effect===6&&Array.from({length:16},(_,i)=><span className="rain-drop" key={i} style={{left:((i*31)%97)+"%",top:((i*17)%65)+"%",animationDelay:(i%5)*.2+"s"}}>╎</span>)}
  {effect===7&&Array.from({length:14},(_,i)=><span className="firefly" key={i} style={{left:((i*41)%95)+"%",top:((i*19)%80)+"%",animationDelay:(i%6)*.3+"s"}}>·</span>)}
  {effect===1&&<span className="effect-symbol">☾</span>}{effect===2&&<span className="effect-symbol">✈</span>}
 </div>}
 {people.map(p=><div key={p.id} className="scene-person" style={{left:p.x*100+"%",top:p.y*100+"%"}}>
   <span className={"person-name"+(p.id===self?" is-self":"")}>{p.id===self?"You · ":""}{p.name}</span>
   <PixelAvatar avatar={p.avatar} size={42}/>
   {p.mood&&<span className="person-mood">{p.mood}</span>}
 </div>)}
 </div>;
}
