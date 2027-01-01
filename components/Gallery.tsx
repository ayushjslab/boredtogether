"use client";
import Link from "next/link";
import { DaySummary } from "./DaySummary";
import { usePublicData } from "./usePublicData";

export function Gallery() {
  const { data, error, retry } = usePublicData("gallery");
  return <main className="page-shell">
    <div className="eyebrow">The archive</div>
    <h1>World gallery</h1>
    <DaySummary/>
    <h2>Past worlds</h2>
    <p>Each guest can add one object a day. The finished world joins this gallery at midnight UTC.</p>
    {error ? <p role="alert">Could not load the gallery. <button className="text-link" onClick={retry}>Try again</button></p>
      : !data ? <p role="status">Loading worlds…</p>
      : !data.days.length ? <div className="gallery-empty">
          <p>No completed worlds yet. Help build the first one.</p>
          <Link href="/lounge" className="secondary">Visit the lounge →</Link>
        </div>
      : <div className="gallery-grid">{data.days.map(day => {
          const url = "/api/world.svg?day=" + day;
          return <article className="gallery-item" key={day}>
            <img alt={"Shared world for " + day} src={url} loading="lazy" width="480" height="265"/>
            <p>{day} UTC</p>
            <a href={url} download={"bored-together-" + day + ".svg"} aria-label={"Save world for " + day}>Save image</a>
          </article>;
        })}</div>}
  </main>;
}
