import { PixelAvatar } from "./Pixel";
import { crowdLevels } from "../lib/crowd";
import type { Activity } from "../lib/protocol";
export function CrowdStage({activity,now}:{activity:Activity;now:number}) {
 const position=activity.position??0, crowd=activity.crowd, level=crowdLevels[crowd?.level??0]??crowdLevels[0];
 return <div className="crowd-game">
  <div className="world-meta"><strong>{level.name}</strong><span>{crowd?.key?"✦ Key found":"◇ Find the key"}</span></div>
  <div className="crowd-stage" role="img" aria-label={`Pip on tile ${position+1} of 8. Crate on tile ${level.hurdle+1}. Key on tile ${level.key+1}. Gate on tile 8.`}>
   <svg viewBox="0 0 320 100" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden>
    <path fill="#443e61" d="M0 0h320v100H0z"/><path fill="#675f80" d="M0 42h320v30H0z"/><path fill="#a2bdab" d="M0 72h320v28H0z"/><path fill="#6e9380" d="M0 87h320v13H0z"/>
    <path fill="#ecd99b" d="M25 8h13v4h4v13h-4v4H25v-4h-4V12h4z"/><path fill="#b3b3ce" d="M70 16h2v2h-2zm65 10h2v2h-2zm52-15h2v2h-2zm60 12h2v2h-2z"/>
    {Array.from({length:8},(_,i)=><g key={i}><rect x={i*40+2} y="74" width="36" height="12" rx="1" fill="#d4c29e"/><rect x={i*40+4} y="84" width="32" height="2" fill="#ad997c"/></g>)}
    <g transform={`translate(${level.hurdle*40+6} 49)`}><rect width="28" height="23" fill="#ac8264"/><rect x="3" y="3" width="22" height="17" fill="#ca9a71"/><path d="M4 5l20 14M24 5L4 19" stroke="#936c54" strokeWidth="3"/></g>
    {!crowd?.key&&<g transform={`translate(${level.key*40+9} 52)`} fill="#ffd779"><path d="M0 0h10v10H0z M7 6h16v4H7z M17 9h4v4h-4z"/><rect x="3" y="3" width="4" height="4" fill="#665879"/></g>}
    <g transform="translate(283 23)"><path d="M0 12h6V4h22v8h5v37H0z" fill="#d6b894"/><path d="M5 14h5V8h14v6h5v35H5z" fill={crowd?.escaped?"#f7e4a5":"#785969"}/><rect x="13" y="29" width="7" height="7" fill="#e5bc72"/></g>
   </svg>
   <div className="crowd-pip" style={{left:(Math.min(position,7)+0.5)*12.5+"%"}}><PixelAvatar avatar="gold" size={34}/></div>
  </div>
  <div className="crowd-feedback">{crowd?.feedback||"Guide Pip to the gate."}</div>
  {!activity.result&&<><div className="world-meta"><span>Round {Math.min(15,(activity.step??0)+1)} / 15</span><strong>{Math.max(0,Math.min(5,Math.ceil(((crowd?.roundEnds??now)-now)/1000)))}s to move</strong></div><progress className="world-progress" aria-label="Time until next move" value={Math.max(0,Math.min(5000,(crowd?.roundEnds??now)-now))} max={5000}/></>}
 </div>;
}
