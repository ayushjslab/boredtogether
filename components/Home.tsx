"use client";
import { ROOM_CAPACITY } from "../lib/protocol";
import { usePublicData } from "./usePublicData";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
export function Home() {
 const {data, error} = usePublicData("status", 10_000);
 const [consent,setConsent]=useState(false);
 const router=useRouter();
 return <main className="home">
  <section className="home-intro">
   <h1>bored<span>?</span></h1>
   <p>someone else probably is too.</p>
   <button className="primary hero-button" onClick={()=>setConsent(true)}>Let's be bored together <span aria-hidden>↗</span></button>
   <p className="home-meta">{data?.full && !data.canJoin ? "The café is full right now. Check back soon." : "No account needed. Just come as you are."}</p>
  </section>
  <section className="preview-wrap" aria-label="Lounge preview">
   <div className="preview-frame"><CafeScene preview/></div>
   <div className="preview-caption"><span><span className="caption-star">✦</span> The café lounge</span>
    <span className="live-count" role="status"><i className={data?"live-dot":"live-dot offline"}/>
      {error ? "Count unavailable" : data ? data.online+" / "+(data.capacity ?? ROOM_CAPACITY)+" in the lounge" : "Connecting…"}
    </span></div>
  </section>
  {consent&&<Consent onClose={()=>setConsent(false)} onEnter={()=>{setConsent(false);router.push("/lounge");}}/>}
 </main>;
}
