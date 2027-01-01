"use client";
import { ROOM_CAPACITY } from "../lib/protocol";
import { usePublicData } from "./usePublicData";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CafeScene } from "./CafeScene";
import { Consent } from "./Consent";
export function Home() {
 const {data, error} = usePublicData("status", 10_000);
 const [consent,setConsent]=useState(false), [checking,setChecking]=useState(false);
 const router=useRouter();
 async function enter() {
  if(checking)return;
  setChecking(true);
  try {
   const r=await fetch("/api/session",{cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(r.ok && (await r.json()).guest?.id) {router.push("/lounge");return;}
  } catch {/* A new or temporarily unavailable session can use the normal consent flow. */}
  finally {setChecking(false);}
  setConsent(true);
 }
 return <main className="home">
  <section className="home-intro">
   <h1>bored<span>?</span></h1>
   <p>someone else probably is too.</p>
   <button className="primary hero-button" disabled={checking} onClick={enter}>{checking?"Opening…":"Let's be bored together"} <span aria-hidden>↗</span></button>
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
