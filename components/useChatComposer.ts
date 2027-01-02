import { useEffect, useRef, useState, type RefObject } from "react";
import type { RoomConnection } from "../lib/room-client";
import type { ChatChannel } from "../lib/protocol";
import { MAX_MENTIONS } from "../lib/mentions";

type Span={id:string;start:number;end:number};

export function useChatComposer(socket:RefObject<RoomConnection|null>,flash:(message:string)=>void,channel:ChatChannel) {
  const [drafts,setDrafts]=useState<Record<ChatChannel,string>>({general:"",adult:""});
  const [replies,setReplies]=useState<Record<ChatChannel,string|null>>({general:null,adult:null});
  const [sending,setSending]=useState(false);
  const draftRefs=useRef<Record<ChatChannel,string>>({general:"",adult:""});
  const spans=useRef<Record<ChatChannel,Span[]>>({general:[],adult:[]});
  const revision=useRef<Record<ChatChannel,number>>({general:0,adult:0});
  const currentChannel=useRef(channel);currentChannel.current=channel;
  const pending=useRef(false),lastTyping=useRef(0);
  const typingTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>{clearTimeout(typingTimer.current);lastTyping.current=0;},[channel]);
  useEffect(()=>()=>clearTimeout(typingTimer.current),[]);

  function typing(value:string){
    revision.current[channel]++;
    const next=value.slice(0,500),previous=draftRefs.current[channel];
    let prefix=0,suffix=0;
    while(prefix<previous.length&&prefix<next.length&&previous[prefix]===next[prefix])prefix++;
    while(suffix<previous.length-prefix&&suffix<next.length-prefix&&previous[previous.length-1-suffix]===next[next.length-1-suffix])suffix++;
    const delta=next.length-previous.length;
    spans.current[channel]=spans.current[channel].flatMap(span=>span.end<=prefix?[span]:span.start>=previous.length-suffix?[{...span,start:span.start+delta,end:span.end+delta}]:[]);
    draftRefs.current[channel]=next;
    setDrafts(old=>({...old,[channel]:next}));
    clearTimeout(typingTimer.current);
    const connection=socket.current;
    if(!connection?.connected)return;
    if(!next){lastTyping.current=0;connection.volatile.emit("chat:typing",false);return;}
    if(Date.now()-lastTyping.current>=2000){lastTyping.current=Date.now();connection.volatile.emit("chat:typing",true);}
    const typingChannel=channel;
    typingTimer.current=setTimeout(()=>{lastTyping.current=0;if(currentChannel.current===typingChannel)connection.volatile.emit("chat:typing",false);},2500);
  }
  function markMention(id:string,start:number,end:number){spans.current[channel]=[...spans.current[channel],{id,start,end}].slice(-30);}
  function setReply(value:string|null){setReplies(old=>({...old,[channel]:value}));}
  function send(){
    const sentChannel=channel,text=draftRefs.current[channel].trim(),reply=replies[channel],connection=socket.current;
    if(!text||pending.current||!connection?.connected)return;
    const sentRevision=revision.current[sentChannel];
    const mentionIds=[...new Set(spans.current[sentChannel].map(span=>span.id))].slice(0,MAX_MENTIONS);
    pending.current=true;setSending(true);
    connection.emit("chat:send",{text,channel:sentChannel,replyTo:reply??undefined,mentionIds},result=>{
      pending.current=false;setSending(false);
      if(socket.current!==connection){flash("Connection changed. Check your message before sending again.");return;}
      if(!result.ok){flash(result.error||"Could not send your message");return;}
      if(revision.current[sentChannel]===sentRevision){
        draftRefs.current[sentChannel]="";spans.current[sentChannel]=[];
        setDrafts(old=>({...old,[sentChannel]:""}));
        if(currentChannel.current===sentChannel){clearTimeout(typingTimer.current);lastTyping.current=0;connection.volatile.emit("chat:typing",false);}
      }
      setReplies(old=>old[sentChannel]===reply?{...old,[sentChannel]:null}:old);
    });
  }
  return {draft:drafts[channel],reply:replies[channel],setReply,sending,send,typing,markMention};
}
