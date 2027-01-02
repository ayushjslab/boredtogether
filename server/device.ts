import {randomBytes} from "node:crypto";
import {z} from "zod";
import {idSchema} from "../lib/validation";
import type {Store} from "./store";
import {SocialError} from "./social";
const input=z.discriminatedUnion("action",[
 z.object({action:z.literal("pair")}),
 z.object({action:z.literal("redeem"),code:z.string().regex(/^[A-Za-z0-9_-]{32}$/),age:z.literal(true),rules:z.literal(true)}),
 z.object({action:z.literal("register"),key:z.string().regex(/^[A-Za-z0-9_-]{87}$/)}),
 z.object({action:z.literal("challenge"),id:idSchema}),
 z.object({action:z.literal("recover"),id:idSchema,nonce:z.string().regex(/^[A-Za-z0-9_-]{43}$/),signature:z.string().regex(/^[A-Za-z0-9_-]{86}$/)})
]);
const message=(id:string,nonce:string)=>new TextEncoder().encode("bt.device.recovery.v1|"+id+"|"+nonce);
const importKey=(key:string)=>crypto.subtle.importKey("raw",Buffer.from(key,"base64url"),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
export class DeviceSessions {
 private transfers=new Map<string,{id:string;expires:number}>();
 private challenges=new Map<string,{id:string;expires:number}>();
 constructor(private store:Store){}
 async handle(id:string|null,raw:unknown){
  const parsed=input.safeParse(raw);if(!parsed.success)throw new SocialError("Invalid device request");
  const d=parsed.data;
  if(d.action==="pair"){
   if(!id||!await this.store.guest(id)||await this.store.banned(id))throw new SocialError("Session required",401);
   const now=Date.now();
   for(const [key,pair] of this.transfers)if(pair.expires<=now||pair.id===id)this.transfers.delete(key);
   if(this.transfers.size>=128)throw new SocialError("Try again later",429);
   const code=randomBytes(24).toString("base64url");
   this.transfers.set(code,{id,expires:now+120000});
   return {data:{code}};
  }
  if(d.action==="redeem"){
   const pair=this.transfers.get(d.code);
   this.transfers.delete(d.code);
   const guest=!id&&pair&&pair.expires>Date.now()&&!await this.store.banned(pair.id)?await this.store.guest(pair.id):null;
   if(!guest)throw new SocialError("Invalid or expired device code",401);
   return {data:{guest},guest};
  }
  if(d.action==="register"){
   if(!id||!await this.store.guest(id)||await this.store.banned(id))throw new SocialError("Session required",401);
   try{await importKey(d.key);}catch{throw new SocialError("Invalid device key");}
   await this.store.registerDeviceKey(id,d.key);
   if(await this.store.deviceKey(id)!==d.key)throw new SocialError("This guest is already linked to a device",409);
   return {data:{ok:true}};
  }
  if(d.action==="challenge"){
   const now=Date.now();for(const [nonce,c] of this.challenges)if(c.expires<=now)this.challenges.delete(nonce);
   if(this.challenges.size>=512)throw new SocialError("Try again later",429);
   const nonce=randomBytes(32).toString("base64url");this.challenges.set(nonce,{id:d.id,expires:now+120000});return {data:{nonce}};
  }
  // Consume before awaiting storage or signature validation (replay-safe across concurrent requests).
  const challenge=this.challenges.get(d.nonce);this.challenges.delete(d.nonce);
  if(!challenge||challenge.id!==d.id||challenge.expires<=Date.now())throw new SocialError("Device recovery unavailable",401);
  const key=await this.store.deviceKey(d.id);
  let valid=false;
  try{valid=!!key&&await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},await importKey(key),Buffer.from(d.signature,"base64url"),message(d.id,d.nonce));}catch{}
  const guest=valid&&!await this.store.banned(d.id)?await this.store.guest(d.id):null;
  if(!guest)throw new SocialError("Device recovery unavailable",401);
  return {data:{guest},guest};
 }
}
