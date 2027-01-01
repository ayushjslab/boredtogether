"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Friendship,Contact} from "../lib/social";
import {localIdentity,fingerprint,type LocalIdentity} from "../lib/private-crypto";
export async function socialRequest(data?:unknown,contact?:string){
 const path=contact?"/api/social/messages?contact="+encodeURIComponent(contact):"/api/social";
 const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(10000),...(data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})});
 if(response.status===404&&!data&&!contact)throw Error("Friends service is temporarily unavailable. Please retry.");
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result)throw Error(result?.error||"Could not reach friends. Please retry.");
 return result;
}
export function useFriends(id:string|undefined,version:number){
 const [list,setList]=useState<Friendship[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(""),[identity,setIdentity]=useState<LocalIdentity|null>(null),[keyError,setKeyError]=useState(""),[ownFingerprint,setOwnFingerprint]=useState("");
 const seq=useRef(0),init=useRef<Promise<void>|null>(null);
 const refresh=useCallback(async()=>{
  if(!id)return;
  const n=++seq.current;
  try{
   const data=await socialRequest() as {friends:Friendship[];publicKey:string|null};
   if(n!==seq.current)return;
   setList(data.friends);setReady(true);setError("");
   if(!init.current){
    init.current=(async()=>{
     try{
      const local=await localIdentity(id,data.publicKey);
      if(!data.publicKey)await socialRequest({action:"key",key:local.publicKey});
      setIdentity(local);setOwnFingerprint(await fingerprint(local.publicKey));setKeyError("");
     }catch(e){setKeyError(e instanceof Error?e.message:"Encryption unavailable");init.current=null;}
    })();
   }
  }catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"Could not load friends");}
 },[id]);
 useEffect(()=>{void refresh();return()=>{seq.current++;};},[refresh,version]);
 useEffect(()=>{if(!id)return;const timer=setInterval(()=>{if(document.visibilityState==="visible")void refresh();},12000);const resume=()=>{if(document.visibilityState==="visible")void refresh();};document.addEventListener("visibilitychange",resume);return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",resume);};},[id,refresh]);
 return {list,ready,error,identity,keyError,ownFingerprint,refresh};
}
export type FriendsState=ReturnType<typeof useFriends>;
export type FocusContact=Contact;
