"use client";
import {useEffect,useState,type RefObject} from "react";
/** Keep a mobile chat inside the actual visible screen, not the layout viewport
 * under the virtual keyboard. Both resize-content and overlay keyboards work. */
export function useChatViewport(active:boolean){
 const [mode,setMode]=useState({keyboard:false,compact:false});
 useEffect(()=>{
  if(!active){setMode({keyboard:false,compact:false});return;}
  const root=document.documentElement, viewport=window.visualViewport, mobile=window.matchMedia("(max-width:820px)");
  let frame=0, fullHeight=0, previousWidth=0;
  const measure=()=>{
   const height=viewport?.height??window.innerHeight;
   const width=viewport?.width??window.innerWidth;
   const top=viewport?.offsetTop??0;
   const focused=document.activeElement;
   const composing=focused instanceof HTMLElement&&!!focused.closest(".chat-panel")&&((focused instanceof HTMLInputElement&&!focused.readOnly&&!focused.disabled&&!["checkbox","radio","button"].includes(focused.type))||focused instanceof HTMLTextAreaElement||focused.isContentEditable);
   // Reset the pre-keyboard baseline on rotation (not during normal IME resizing).
   if(!previousWidth||Math.abs(width-previousWidth)>80){fullHeight=height;previousWidth=width;}
   if(!composing)fullHeight=Math.max(height,fullHeight);
   else if(height>fullHeight)fullHeight=height;
   root.style.setProperty("--visible-height",`${height}px`);
   root.style.setProperty("--visual-top",`${top}px`);
   const keyboard=mobile.matches&&composing&&(fullHeight-height>84||height<440);
   const compact=mobile.matches&&(keyboard||height<480);
   setMode(old=>old.keyboard===keyboard&&old.compact===compact?old:{keyboard,compact});
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
  measure();
  viewport?.addEventListener("resize",schedule);viewport?.addEventListener("scroll",schedule);
  window.addEventListener("resize",schedule);window.addEventListener("orientationchange",schedule);
  document.addEventListener("focusin",schedule);document.addEventListener("focusout",schedule);mobile.addEventListener("change",schedule);
  return()=>{cancelAnimationFrame(frame);viewport?.removeEventListener("resize",schedule);viewport?.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);window.removeEventListener("orientationchange",schedule);document.removeEventListener("focusin",schedule);document.removeEventListener("focusout",schedule);mobile.removeEventListener("change",schedule);root.style.removeProperty("--visible-height");root.style.removeProperty("--visual-top");};
 },[active]);
 return mode;
}
/** Preserve bottom-follow while the conversation's viewport shrinks or grows. */
export function useKeepChatBottom(scroll:RefObject<HTMLDivElement|null>,following:RefObject<boolean>,active:boolean){
 useEffect(()=>{if(!active||!scroll.current||!globalThis.ResizeObserver)return;const el=scroll.current;const observer=new ResizeObserver(()=>{if(following.current)el.scrollTop=el.scrollHeight;});observer.observe(el);return()=>observer.disconnect();},[scroll,following,active]);
}
