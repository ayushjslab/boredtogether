"use client";
import { usePublicData } from "./usePublicData";

export function DaySummary() {
 const {data: stats, error, retry} = usePublicData("stats");
 if(error) return <p role="alert">Room summary unavailable. <button className="text-link" onClick={retry}>Retry summary</button></p>;
 if(!stats) return <p role="status">Loading today's summary…</p>;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420" viewBox="0 0 800 420"><rect width="800" height="420" rx="24" fill="#f7f3e9"/><text x="48" y="72" font-family="Georgia,serif" font-size="40" fill="#49354f">Bored Together</text><text x="48" y="130" font-family="sans-serif" font-size="22" fill="#746879">Daily room summary · '+new Date().toISOString().slice(0,10)+' UTC</text><g font-family="sans-serif" font-size="26" fill="#342a3e"><text x="48" y="205">'+stats.visitors+' guest visits</text><text x="48" y="260">'+stats.contributions+' world contributions</text><text x="48" y="315">'+stats.activities+' completed activities</text></g></svg>';
 const totals = [
   [stats.visitors, "Guests"],
   [stats.contributions, "Objects placed"],
   [stats.activities, "Activities"],
   [Math.round(stats.seconds / 60), "Minutes together"]
 ] as const;
 return <section className="day-summary" aria-label="Room summary">
  <div className="summary-head">
    <div><div className="eyebrow">Today · UTC</div><h2>Room summary</h2></div>
    <a className="secondary" download="bored-together-summary.svg" href={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}>Save summary card</a>
  </div>
  <dl className="summary-totals">
    {totals.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value.toLocaleString()}</dd></div>)}
  </dl>
  {!!stats.countries.length&&<p>Countries selected by guests · {stats.countries.map(c=>new Intl.DisplayNames(["en"],{type:"region"}).of(c.code)+" ("+c.visitors+")").join(", ")}</p>}
 </section>;
}
