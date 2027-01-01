"use client";
import { io } from "socket.io-client";
import { ROOM_FULL } from "./protocol";
import type { ClientEvents, ServerEvents, Ack } from "./protocol";

interface LifecycleEvents {
  connect:()=>void;
  disconnect:()=>void;
  connect_error:(error:Error)=>void;
}
type IncomingEvents=ServerEvents&LifecycleEvents;
export interface RoomConnection {
  readonly connected:boolean;
  on<E extends keyof IncomingEvents>(event:E,listener:IncomingEvents[E]):void;
  emit<E extends keyof ClientEvents>(event:E,...args:Parameters<ClientEvents[E]>):void;
  volatile:Pick<RoomConnection,"emit">;
  connect():void;
  disconnect():void;
}
const ACK_TIMEOUT = 8000;

// Socket.IO puts an error before the result when ackTimeout is enabled.
// Adapt it here so both transports finish each action exactly once.
function socketRoomConnection(): RoomConnection {
  const socket = io({ autoConnect: false, ackTimeout: ACK_TIMEOUT });
  function sender(volatile: boolean): RoomConnection["emit"] {
    return (event, ...params) => {
      const args: unknown[] = [...params];
      const last = args.at(-1);
      if (typeof last === "function") {
        const ack = args.pop() as Ack;
        if (!socket.connected) {
          ack({ ok: false, error: "Reconnect to continue" });
          return;
        }
        args.push((error: Error | null, result?: Parameters<Ack>[0]) => {
          if (!error && result) ack(result);
          else ack({ ok: false, error: socket.connected ? "The server did not respond" : "Disconnected" });
        });
      }
      if (socket.connected) (volatile ? socket.volatile : socket).emit(event, ...args);
    };
  }
  return {
    get connected() { return socket.connected; },
    on(event, listener) { socket.on<string>(event, listener); },
    emit: sender(false),
    volatile: { emit: sender(true) },
    connect() { socket.connect(); },
    disconnect() { socket.disconnect(); }
  };
}

type Callback=(...args:unknown[])=>void;
class NativeRoomConnection implements RoomConnection {
  private ws:WebSocket|null=null;
  private listeners=new Map<string,Callback[]>();
  private pending=new Map<number,{fn:Ack;timer:ReturnType<typeof setTimeout>}>();
  private sequence=0;
  private retry:ReturnType<typeof setTimeout>|undefined;
  private delay=1000;
  private stopped=true;
  get connected(){return this.ws?.readyState===WebSocket.OPEN;}
  readonly volatile={emit:<E extends keyof ClientEvents>(event:E,...args:Parameters<ClientEvents[E]>)=>this.emit(event,...args)};
  on<E extends keyof IncomingEvents>(event:E,listener:IncomingEvents[E]){
    const list=this.listeners.get(event)||[];list.push(listener as Callback);this.listeners.set(event,list);
  }
  private dispatch(event:string,...args:unknown[]){for(const fn of this.listeners.get(event)||[])fn(...args);}
  connect(){
    this.stopped=false;
    if(this.retry){clearTimeout(this.retry);this.retry=undefined;}
    if(this.ws&&this.ws.readyState<=WebSocket.OPEN)return;
    const url=new URL("/ws",location.href);url.protocol=url.protocol==="https:"?"wss:":"ws:";
    const ws=new WebSocket(url);this.ws=ws;
    ws.onopen=()=>{if(this.ws!==ws)return;this.delay=1000;this.dispatch("connect");};
    ws.onmessage=e=>{
      if(this.ws!==ws||typeof e.data!=="string")return;
      try{
        const m=JSON.parse(e.data);
        if(typeof m.ack==="number"){const p=this.pending.get(m.ack);if(p){clearTimeout(p.timer);this.pending.delete(m.ack);p.fn(m.result);}return;}
        if(typeof m.event==="string"&&Array.isArray(m.args))this.dispatch(m.event,...m.args);
      }catch{/* Ignore malformed frames. */}
    };
    ws.onerror=()=>{/* The close handler checks capacity before showing an error. */};
    ws.onclose=async e=>{
      if(this.ws!==ws)return;this.ws=null;this.failPending();this.dispatch("disconnect");
      if(this.stopped||e.code===4001)return;
      let full=false;
      try {
        const response=await fetch("/api/status",{cache:"no-store",signal:AbortSignal.timeout(4000)});
        if(response.ok){const state=await response.json();full=state.canJoin===false;}
      }catch{/* Network may still be offline. */}
      if(this.stopped||this.ws)return;
      this.dispatch("connect_error",new Error(full?ROOM_FULL:"Could not connect to the lounge"));
      this.retry=setTimeout(()=>this.connect(),full?15000:this.delay);
      this.delay=Math.min(15000,this.delay*2);
    };
  }
  emit<E extends keyof ClientEvents>(event:E,...params:Parameters<ClientEvents[E]>){
    const args:unknown[]=[...params];const last=args.at(-1);
    const callback=typeof last==="function"?args.pop() as Ack:undefined;
    if(!this.connected){callback?.({ok:false,error:"Reconnect to continue"});return;}
    const id=callback?++this.sequence:undefined;
    if(callback&&id!==undefined){
      const timer=setTimeout(()=>{this.pending.delete(id);callback({ok:false,error:"The server did not respond"});},ACK_TIMEOUT);
      this.pending.set(id,{fn:callback,timer});
    }
    this.ws!.send(JSON.stringify({event,args,id}));
  }
  private failPending(){
    for(const p of this.pending.values()){clearTimeout(p.timer);p.fn({ok:false,error:"Disconnected"});}
    this.pending.clear();
  }
  disconnect(){
    this.stopped=true;if(this.retry)clearTimeout(this.retry);this.retry=undefined;
    const ws=this.ws;this.ws=null;
    if(ws&&ws.readyState<=WebSocket.OPEN)ws.close();
    this.failPending();
  }
}
export function createRoomConnection():RoomConnection {
  return process.env.NEXT_PUBLIC_ROOM_TRANSPORT==="websocket"?new NativeRoomConnection():socketRoomConnection();
}
