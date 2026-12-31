"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
export function Home() {
 const [online,setOnline]=useState<number|null>(null), [consent,setConsent]=useState(false);
 const router=useRouter();
 useEffect(()=>{
  let live=true;
  const refresh=()=>fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live)setOnline(d.online);}).catch(()=>{if(live)setOnline(null);});
  void refresh(); const timer=setInterval(refresh,10000); return ()=>{live=false;clearInterval(timer);};
 },[]);
 return <main className="home">
  <section className="home-intro">
   <div className="eyebrow intro-label"><span className="tiny-spark">✦</span> A shared little corner of the internet</div>
   <h1>bored<span>?</span></h1>
   <p>someone else probably is too.</p>
   <button className="primary hero-button" onClick={()=>setConsent(true)}>Let's be bored together <span aria-hidden>↗</span></button>
  </section>
  <section className="preview-wrap" aria-label="Lounge preview">
   <div className="preview-frame"><CafeScene preview/></div>
   <div className="preview-caption"><span><span className="caption-star">✦</span> The café lounge</span>
    <span className="live-count"><i className="live-dot"/>{online===null?"Connecting…":online+" in the lounge"}</span></div>
  </section>
  {consent&&<Consent onClose={()=>setConsent(false)} onEnter={()=>{setConsent(false);router.push("/lounge");}}/>}
 </main>;
}
