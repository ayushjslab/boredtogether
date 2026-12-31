"use client";
import { useEffect, useState } from "react";
type Stats={visitors:number;contributions:number;activities:number;seconds:number;countries:{code:string;visitors:number}[]};
export function DaySummary() {
 const [stats,setStats]=useState<Stats|null>(null);
 useEffect(()=>{fetch("/api/stats",{cache:"no-store"}).then(r=>r.json()).then(setStats).catch(()=>{});},[]);
 if(!stats)return null;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420" viewBox="0 0 800 420"><rect width="800" height="420" rx="24" fill="#f7f3e9"/><text x="48" y="72" font-family="Georgia,serif" font-size="40" fill="#49354f">Bored Together</text><text x="48" y="130" font-family="sans-serif" font-size="22" fill="#746879">Daily room summary · '+new Date().toISOString().slice(0,10)+' UTC</text><g font-family="sans-serif" font-size="26" fill="#342a3e"><text x="48" y="205">'+stats.visitors+' guest visits</text><text x="48" y="260">'+stats.contributions+' world contributions</text><text x="48" y="315">'+stats.activities+' completed activities</text></g></svg>';
 return <section className="day-summary"><div className="eyebrow">Today · UTC</div><h2>Room summary</h2>
  <p>{stats.visitors} guest visits · {stats.contributions} world contributions · {stats.activities} activities</p>
  <p>About {Math.round(stats.seconds/60)} minutes spent together.</p>
  {!!stats.countries.length&&<p>Countries selected by guests · {stats.countries.map(c=>new Intl.DisplayNames(["en"],{type:"region"}).of(c.code)+" ("+c.visitors+")").join(", ")}</p>}
  <a className="secondary" download="bored-together-summary.svg" href={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}>Save summary card</a>
 </section>;
}
