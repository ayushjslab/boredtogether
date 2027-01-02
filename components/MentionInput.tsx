"use client";
import { useEffect, useRef, useState } from "react";
import type { Avatar } from "../lib/protocol";
import { PixelAvatar } from "./Pixel";

type Person = {id:string;name:string;avatar:Avatar};
type Query = {start:number;end:number;text:string};
type Props = {value:string;people:Person[];disabled?:boolean;onChange:(value:string)=>void;onMention:(id:string,start:number,end:number)=>void};

function queryAt(value:string,caret:number):Query|null {
 const start=value.lastIndexOf("@",caret-1);
 if(start<0 || (start>0&&/[\p{L}\p{M}\p{N}_@]/u.test(value[start-1])))return null;
 const text=value.slice(start+1,caret);
 if(text.length>20||! /^[\p{L}\p{M}\p{N} _'’-]*$/u.test(text))return null;
 return {start,end:caret,text};
}

export function MentionInput({value,people,disabled,onChange,onMention}:Props){
 const input=useRef<HTMLInputElement>(null),skipSelect=useRef(false),blurTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const [query,setQuery]=useState<Query|null>(null),[active,setActive]=useState(-1);
 useEffect(()=>()=>clearTimeout(blurTimer.current),[]);
 const term=query?.text.normalize("NFKC").toLowerCase()??"";
 const matches=query?people.filter(p=>p.name.normalize("NFKC").toLowerCase().startsWith(term)).slice(0,10):[];
 const open=!!query&&matches.length>0;
 function update(text:string,caret:number){setQuery(queryAt(text,caret));setActive(-1);}
 function choose(person:Person){
  if(!query)return;
  const after=value.slice(query.end), space=after.startsWith(" ")?"":" ";
  const next=value.slice(0,query.start)+"@"+person.name+space+after;
  if(next.length>500)return;
  const end=query.start+person.name.length+1;
  onChange(next);onMention(person.id,query.start,end);setQuery(null);setActive(-1);
  requestAnimationFrame(()=>{skipSelect.current=true;input.current?.focus();input.current?.setSelectionRange(end+1,end+1);setTimeout(()=>{skipSelect.current=false;},0);});
 }
 return <div className="mention-composer">
  {open&&<div className="mention-menu" id="mention-list" role="listbox" aria-label="People to mention">
   {matches.map((person,index)=><button type="button" role="option" id={"mention-"+person.id} aria-selected={active===index} key={person.id} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(person)}><PixelAvatar avatar={person.avatar} size={24}/><span>{person.name}</span></button>)}
  </div>}
  <input ref={input} id="chat-message" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?"mention-list":undefined} aria-activedescendant={open&&active>=0?"mention-"+matches[active]?.id:undefined} inputMode="text" enterKeyHint="send" autoComplete="off" aria-label="Chat message" placeholder="Write a message…" maxLength={500} value={value} disabled={disabled}
   onChange={e=>{onChange(e.target.value);update(e.target.value,e.target.selectionStart??e.target.value.length);}}
   onSelect={e=>{if(!skipSelect.current)update(e.currentTarget.value,e.currentTarget.selectionStart??e.currentTarget.value.length);}}
   onBlur={()=>{blurTimer.current=setTimeout(()=>setQuery(null),150);}}
   onFocus={()=>clearTimeout(blurTimer.current)}
   onKeyDown={e=>{if(!open)return;if(e.key==="ArrowDown"){e.preventDefault();setActive(i=>(i+1)%matches.length);}else if(e.key==="ArrowUp"){e.preventDefault();setActive(i=>i<=0?matches.length-1:i-1);}else if(e.key==="Escape"){e.preventDefault();setQuery(null);}else if(e.key==="Enter"&&active>=0){e.preventDefault();choose(matches[active]);}}}/>
 </div>;
}
