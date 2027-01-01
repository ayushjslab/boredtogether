"use client";
import { useState } from "react";
import { objects, type Ack, type Placement, type WorldObject } from "../lib/protocol";
import { worldSvg, objectSvg, objectName, worldTheme } from "../lib/world-art";
const uri=(svg:string)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
export function WorldGrid({placements,seed="",remaining=1,onPlace,readOnly=false,daily=false,disabled=false}:{placements:Placement[];seed?:string;remaining?:number;onPlace?:(p:Placement,ack:Ack)=>void;readOnly?:boolean;daily?:boolean;disabled?:boolean}) {
 const [type,setType]=useState<WorldObject>("tree"),[tile,setTile]=useState<{x:number;y:number}|null>(null),[pending,setPending]=useState(false),[notice,setNotice]=useState(""),[confirmed,setConfirmed]=useState<Placement[]>([]);
 const occupied=(x:number,y:number)=>placements.some(p=>p.x===x&&p.y===y)||confirmed.some(p=>p.x===x&&p.y===y);
 const newPieces=confirmed.filter(p=>!placements.some(q=>q.x===p.x&&q.y===p.y));
 const left=Math.max(0,remaining-newPieces.length);
 const full=placements.length+newPieces.length>=60,locked=readOnly||disabled||!left||full;
 const confirm=()=>{if(!tile||locked||pending||occupied(tile.x,tile.y)||!onPlace)return; const p={...tile,type};setPending(true);setNotice("");onPlace(p,r=>{setPending(false);if(r.ok){setConfirmed(v=>[...v,p]);setTile(null);setNotice("Piece placed!");}else setNotice(r.error||"Couldn't place that piece.");});};
 return <div className="world-editor">
  <div className="world-meta"><strong>{worldTheme(seed)}</strong><span>{Math.min(60,placements.length+newPieces.length)} / 60 plots</span></div>
  <progress className="world-progress" aria-label="World completion" value={placements.length+newPieces.length} max={60}/>
  {(!readOnly&&left>0&&!full)&&<div className="object-picker" aria-label="Choose an object">{objects.map(o=><button type="button" className={o===type?"selected":""} key={o} disabled={pending} onClick={()=>{setType(o);setNotice("");}} aria-pressed={o===type} title={objectName(o)}><img src={uri(objectSvg(o))} alt=""/><span>{objectName(o)}</span></button>)}</div>}
  <div className="world-image" style={{backgroundImage:`url("${uri(worldSvg([...placements,...newPieces],seed))}")`}}>
   <div className="world-cells">{Array.from({length:60},(_,i)=>{
    const x=i%10,y=Math.floor(i/10),taken=occupied(x,y),selected=tile?.x===x&&tile?.y===y&&!taken;
    return <button key={i} type="button" disabled={locked||taken||pending} className={selected?"world-selected":taken?"world-occupied":""} aria-pressed={selected} aria-label={`Place ${type} at row ${y+1}, column ${x+1}`} onClick={()=>{setTile({x,y});setNotice("");}}>{selected&&!locked&&<img className="world-ghost" src={uri(objectSvg(type))} alt=""/>}</button>;
   })}</div>
  </div>
  {!readOnly&&<div className="world-controls"><div><strong>{full?"The world is complete!":left===0?daily?"You're part of today's world!":"You've placed all your pieces!":left+" "+(left===1?"piece":"pieces")+" left"}</strong><small>{full?"Save what everyone made together.":left===0?daily?"Come back after the next UTC reset.":"Watch everyone else's creations appear.":tile&&!occupied(tile.x,tile.y)?`${objectName(type)} · row ${tile.y+1}, column ${tile.x+1}`: "Choose an object, then tap an empty plot."}</small></div>
   {left>0&&!full&&<button className="primary" disabled={!tile||pending||locked||!!(tile&&occupied(tile.x,tile.y))} onClick={confirm}>{pending?"Placing…":"Place piece"}</button>}</div>}
  {notice&&<small role="status">{notice}</small>}
  {(daily||readOnly)&&<a className="world-save" download={daily?`bored-together-${seed}.svg`:"collective-world.svg"} href={uri(worldSvg(placements,seed))}>↓ Save world artwork</a>}
 </div>;
}
