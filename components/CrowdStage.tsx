import { PixelAvatar } from "./Pixel";
export function CrowdStage({position=1}:{position?:number}) {
 return <div className="crowd-stage" role="img" aria-label={"Pip is at step "+position+" of 6"}>
  <svg viewBox="0 0 360 100" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden>
   <path fill="#ddd0b4" d="M0 0h360v100H0z"/><path fill="#b3a38e" d="M0 70h360v30H0z"/>
   <path fill="#c9bba3" d="M0 20h360v2H0zm0 42h360v3H0z"/>
   <path fill="#594455" d="M307 17h36v4h5v49h-46V21h5z"/>
   <path fill="#9e6f5e" d="M309 24h32v46h-32z"/><path fill="#e7c081" d="M332 45h4v4h-4z"/>
   {Array.from({length:6},(_,i)=><path key={i} fill="#8b786d" d={"M"+(20+i*52)+" 73h35v3h-35z"}/>)}
  </svg>
  <div className="crowd-pip" style={{left:8+Math.min(position,6)*13+"%"}}><PixelAvatar avatar="gold" size={34}/></div>
 </div>;
}
