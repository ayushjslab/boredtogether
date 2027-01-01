"use client";
import {useEffect,useRef,useState} from "react";
import {translateLocal,translationSupported,deviceLanguage,languageName} from "../lib/translation";
export function TranslationSetting({enabled,onChange}:{enabled:boolean;onChange:(v:boolean)=>void}){
 const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 return <label className="translation-setting"><input type="checkbox" checked={enabled} onChange={e=>onChange(e.target.checked)}/> Auto-translate{ready?" · "+languageName(deviceLanguage()):""}{ready&&!translationSupported()&&<small>Not supported in this browser; originals shown.</small>}</label>;
}
export function TranslatedText({text,enabled,privateText=false}:{text:string;enabled:boolean;privateText?:boolean}){
 const [translated,setTranslated]=useState<string|null>(null),[original,setOriginal]=useState(false),[busy,setBusy]=useState(false),[download,setDownload]=useState(false),[error,setError]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{setTranslated(null);setOriginal(false);setError(false);setDownload(false);if(!enabled||!translationSupported())return;let live=true;const run=()=>{translateLocal(text,deviceLanguage(),false,privateText).then(t=>{if(live){setTranslated(t.text??null);setDownload(t.status==="download");}}).catch(()=>{});};const el=root.current;if(!el||!globalThis.IntersectionObserver){run();return()=>{live=false;};}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();run();}});observer.observe(el);return()=>{live=false;observer.disconnect();};},[text,enabled,privateText]);
 async function explicit(){setBusy(true);setError(false);try{const t=await translateLocal(text,deviceLanguage(),true,privateText);setTranslated(t.text??null);setDownload(t.status==="download");setError(t.status==="unavailable");}catch{setError(true);setDownload(true);}finally{setBusy(false);}}
 const showing=enabled&&!original&&translated?translated:text;
 return <div ref={root} className="translated-text"><p>{showing.split(/(@[\p{L}\p{N}_-]+)/u).map((t,i)=>t.startsWith("@")?<b className="mention" key={i}>{t}</b>:t)}</p>{enabled&&translated?<button className="translation-link" onClick={()=>setOriginal(v=>!v)}>{original?"Show translation":"Translated locally · Original"}</button>:enabled&&(download||error)&&translationSupported()&&<button className="translation-link" onClick={explicit} disabled={busy}>{busy?"Translating…":error?"Original · translation unavailable":"Translate"}</button>}{privateText&&translated&&!original&&<span className="sr-only">Translated on your device</span>}</div>;
}
