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
  // Some Android in-app WebViews report the previous keyboard-sized visual
  // viewport after the keyboard has closed. Use the layout viewport when idle,
  // and trust visualViewport only while composition genuinely shrinks it.
  const timers=new Set<ReturnType<typeof setTimeout>>();
  const measure=()=>{
   const visualHeight=viewport?.height??window.innerHeight;
   const layoutHeight=Math.max(window.innerHeight,root.clientHeight);
   const width=window.innerWidth;
   const focused=document.activeElement;
   const composing=focused instanceof HTMLElement&&!!focused.closest(".chat-panel")&&((focused instanceof HTMLInputElement&&!focused.readOnly&&!focused.disabled&&!["checkbox","radio","button"].includes(focused.type))||focused instanceof HTMLTextAreaElement||focused.isContentEditable);
   const zoomed=!!viewport&&viewport.scale>1.05;
   if(!previousWidth||Math.abs(width-previousWidth)>80){fullHeight=Math.max(visualHeight,layoutHeight);previousWidth=width;}
   const keyboard=mobile.matches&&!zoomed&&composing&&(Math.max(fullHeight,layoutHeight)-visualHeight>84||visualHeight<440);
   const height=keyboard?visualHeight:Math.max(visualHeight,layoutHeight);
   if(!keyboard)fullHeight=Math.max(fullHeight,height);
   const top=keyboard?viewport?.offsetTop??0:0;
   root.style.setProperty("--visible-height",`${height}px`);
   root.style.setProperty("--visual-top",`${top}px`);
   const compact=mobile.matches&&(keyboard||height<560);
   setMode(old=>old.keyboard===keyboard&&old.compact===compact?old:{keyboard,compact});
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
  // WebViews sometimes finalize the resize animation without emitting another
  // visualViewport event. Recheck after focus/visibility transitions.
  const settle=()=>{schedule();for(const t of timers)clearTimeout(t);timers.clear();for(const delay of [120,350,800]){const timer=setTimeout(()=>{timers.delete(timer);schedule();},delay);timers.add(timer);}};
  measure();settle();
  viewport?.addEventListener("resize",schedule);viewport?.addEventListener("scroll",schedule);
  window.addEventListener("resize",schedule);window.addEventListener("orientationchange",settle);window.addEventListener("pageshow",settle);
  document.addEventListener("focusin",settle);document.addEventListener("focusout",settle);document.addEventListener("visibilitychange",settle);mobile.addEventListener("change",settle);
  return()=>{cancelAnimationFrame(frame);for(const t of timers)clearTimeout(t);viewport?.removeEventListener("resize",schedule);viewport?.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);window.removeEventListener("orientationchange",settle);window.removeEventListener("pageshow",settle);document.removeEventListener("focusin",settle);document.removeEventListener("focusout",settle);document.removeEventListener("visibilitychange",settle);mobile.removeEventListener("change",settle);root.style.removeProperty("--visible-height");root.style.removeProperty("--visual-top");};
 },[active]);
 return mode;
}
/** Preserve bottom-follow while the conversation's viewport shrinks or grows. */
export function useKeepChatBottom(scroll:RefObject<HTMLDivElement|null>,following:RefObject<boolean>,active:boolean){
 useEffect(()=>{if(!active||!scroll.current||!globalThis.ResizeObserver)return;const el=scroll.current;const observer=new ResizeObserver(()=>{if(following.current)el.scrollTop=el.scrollHeight;});observer.observe(el);return()=>observer.disconnect();},[scroll,following,active]);
}
