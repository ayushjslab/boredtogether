"use client";
import { useState } from "react";
import { objects, type Placement, type WorldObject } from "../lib/protocol";
import { worldSvg } from "../lib/world-art";
const symbols:Record<WorldObject,string>={tree:"🌳",house:"🏠",bench:"▰",rock:"🪨",flower:"🌼",creature:"✦"};
export function WorldGrid({placements,onPlace}:{placements:Placement[];onPlace:(p:Placement)=>void}) {
 const [type,setType]=useState<WorldObject>("tree");
 const image="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(worldSvg(placements));
 return <div className="world-editor">
  <div className="world-image" style={{backgroundImage:`url("${image}")`}}>
   <div className="world-cells">{Array.from({length:60},(_,i)=>{
    const x=i%10,y=Math.floor(i/10), occupied=placements.some(p=>p.x===x&&p.y===y);
    return <button key={i} disabled={occupied} aria-label={`Place ${type} at row ${y+1}, column ${x+1}`} onClick={()=>onPlace({x,y,type})}/>;
   })}</div>
  </div>
  <div className="object-picker" aria-label="Choose an object">{objects.map(o=><button className={o===type?"selected":""} key={o} onClick={()=>setType(o)} aria-pressed={o===type}>{symbols[o]} {o}</button>)}</div>
  <small>Choose an object, then an empty square.</small>
 </div>;
}
