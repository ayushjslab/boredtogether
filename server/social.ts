import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { Store } from "./store";
import { idSchema, messageSchema } from "../lib/validation";
import { pair, type Friendship, type PrivateMessage } from "../lib/social";
const keySchema=z.string().regex(/^[A-Za-z0-9_-]{87}$/);
const ivSchema=z.string().regex(/^[A-Za-z0-9_-]{16}$/);
const cipherSchema=z.string().min(23).max(2800).regex(/^[A-Za-z0-9_-]+$/);
const input=z.discriminatedUnion("action",[
 z.object({action:z.literal("key"),key:keySchema}),
 z.object({action:z.enum(["request","accept","remove","block"]),target:idSchema}),
 z.object({action:z.literal("send"),target:idSchema,id:idSchema,iv:ivSchema,ciphertext:cipherSchema}),
 z.object({action:z.literal("report"),target:idSchema,id:idSchema,reason:z.string().trim().min(3).max(300),text:messageSchema.shape.text})
]);
export class SocialError extends Error { constructor(message:string,public status=400){super(message);} }
export class SocialService {
 constructor(private store:Store){}
 private async allowed(id:string,target:string) {
  if(id===target||!await this.store.guest(target)||await this.store.banned(target)||(await this.store.blocks(id)).includes(target)||(await this.store.blocks(target)).includes(id))throw new SocialError("Guest unavailable",404);
 }
 async list(id:string):Promise<{friends:Friendship[];publicKey:string|null}> {
  const friends:Friendship[]=[];
  for(const edge of await this.store.edges(id)) {
   const target=edge.a===id?edge.b:edge.a;
   try{await this.allowed(id,target);}catch(e){if(e instanceof SocialError)continue;throw e;}
   const g=await this.store.guest(target);if(!g)continue;
   friends.push({contact:{id:g.id,name:g.name,avatar:g.avatar},status:edge.accepted?"accepted":edge.requester===id?"outgoing":"incoming",publicKey:edge.accepted?await this.store.publicKey(target):null});
  }
  return {friends,publicKey:await this.store.publicKey(id)};
 }
 async history(id:string,raw:string|null) {
  const p=idSchema.safeParse(raw);if(!p.success)throw new SocialError("Invalid contact");
  await this.allowed(id,p.data);const [a,b]=pair(id,p.data);
  if(!(await this.store.edge(a,b))?.accepted)throw new SocialError("Accept a friend request first",403);
  return {messages:await this.store.privateMessages(a,b)};
 }
 async change(id:string,raw:unknown):Promise<{ok:true;notify:string[]}> {
  const parsed=input.safeParse(raw);if(!parsed.success)throw new SocialError("Invalid input");
  const d=parsed.data;
  if(d.action==="key") {
   try {await crypto.subtle.importKey("raw",Buffer.from(d.key,"base64url"),{name:"ECDH",namedCurve:"P-256"},false,[]);}catch{throw new SocialError("Invalid encryption key");}
   await this.store.registerKey(id,d.key);
   if(await this.store.publicKey(id)!==d.key)throw new SocialError("Encryption identity already exists. Use your original browser.",409);
   return {ok:true,notify:(await this.store.edges(id)).filter(e=>e.accepted).map(e=>e.a===id?e.b:e.a)};
  }
  const target=d.target,[a,b]=pair(id,target);
  if(d.action==="remove") {await this.store.deleteEdge(a,b);return {ok:true,notify:[id,target]};}
  if(d.action==="block") {
   if(id===target||!await this.store.guest(target))throw new SocialError("Guest unavailable",404);
   await this.store.block(id,target);await this.store.deleteEdge(a,b);return {ok:true,notify:[id,target]};
  }
  if(d.action==="report") {
   const m=await this.store.privateMessage(d.id);
   if(!m||m.sender!==target||m.recipient!==id)throw new SocialError("Message unavailable",404);
   const g=await this.store.guest(target);if(!g)throw new SocialError("Guest unavailable",404);
   await this.store.report({id:randomUUID(),reporter:id,target,messageId:m.id,reason:"Private message (recipient supplied evidence): "+d.reason,evidence:{id:m.id,author:{id:g.id,name:g.name,avatar:g.avatar,mood:""},text:d.text,created:m.created,replyTo:null,reactions:{}},created:Date.now(),status:"open"});
   return {ok:true,notify:[]};
  }
  await this.allowed(id,target);
  const edge=await this.store.edge(a,b);
  if(d.action==="request") {
   if(!edge){if((await this.store.edges(id)).length>=100||(await this.store.edges(target)).length>=100)throw new SocialError("Friend list is full",409);await this.store.addEdge(a,b,id);}
  }else if(d.action==="accept") {
   if(!edge||edge.requester===id||!await this.store.acceptEdge(a,b,id))throw new SocialError("No incoming request",409);
  }else if(d.action==="send") {
   if(!edge?.accepted)throw new SocialError("Accept a friend request first",403);
   if(!await this.store.publicKey(id)||!await this.store.publicKey(target))throw new SocialError("Both friends must enable private encryption",409);
   const decoded=Buffer.from(d.ciphertext,"base64url");
   if(decoded.length<17||decoded.length>2100||decoded.toString("base64url")!==d.ciphertext)throw new SocialError("Invalid encrypted message");
   const m:PrivateMessage={id:d.id,sender:id,recipient:target,iv:d.iv,ciphertext:d.ciphertext,created:Date.now()};
   if(!await this.store.savePrivateMessage(m)) {
    const old=await this.store.privateMessage(m.id);
    if(!old||old.sender!==id||old.recipient!==target||old.iv!==m.iv||old.ciphertext!==m.ciphertext)throw new SocialError("Message ID unavailable",409);
   }
  }
  return {ok:true,notify:[id,target]};
 }
}
