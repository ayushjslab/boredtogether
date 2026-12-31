"use client";
import { DaySummary } from "./DaySummary";
import { useEffect, useState } from "react";
export function Gallery() {
 const [days,setDays]=useState<string[]|null>(null), [error,setError]=useState(false);
 useEffect(()=>{fetch("/api/gallery").then(r=>r.json()).then(d=>setDays(d.days)).catch(()=>setError(true));},[]);
 return <main className="page-shell"><div className="eyebrow">The archive</div><h1>World gallery</h1>
 <DaySummary/>
 <p>Each day, visitors add one object to a shared world. Completed worlds are archived at midnight UTC.</p>
 {error?<p role="alert">Could not load the gallery.</p>:!days?<p>Loading…</p>:days.length===0?<p>No completed worlds yet. Come back after the first daily reset.</p>:
 <div className="gallery-grid">{days.map(d=><article className="gallery-item" key={d}><img alt={"Shared world for "+d} src={"/api/world.svg?day="+d}/><p>{d} UTC</p><a href={"/api/world.svg?day="+d} download={"bored-together-"+d+".svg"}>Save image</a></article>)}</div>}
 </main>;
}
