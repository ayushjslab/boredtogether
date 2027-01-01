import type { Avatar } from "./protocol";
export type Contact = { id:string; name:string; avatar:Avatar };
export type Friendship = { contact:Contact; status:"incoming"|"outgoing"|"accepted"; publicKey:string|null };
export type SocialEdge = { a:string; b:string; requester:string; accepted:boolean };
export type PrivateMessage = { id:string; sender:string; recipient:string; iv:string; ciphertext:string; created:number };
export const PRIVATE_RETENTION = 30*86400000;
export const friendCode = (id:string) => "@"+id;
export const pair = (a:string,b:string):[string,string] => a<b?[a,b]:[b,a];
export interface SocialStore {
  publicKey(id:string):Promise<string|null>;
  registerKey(id:string,key:string):Promise<void>;
  edges(id:string):Promise<SocialEdge[]>;
  edge(a:string,b:string):Promise<SocialEdge|null>;
  addEdge(a:string,b:string,requester:string):Promise<void>;
  acceptEdge(a:string,b:string,recipient:string):Promise<boolean>;
  deleteEdge(a:string,b:string):Promise<void>;
  privateMessages(a:string,b:string):Promise<PrivateMessage[]>;
  privateMessage(id:string):Promise<PrivateMessage|null>;
  savePrivateMessage(message:PrivateMessage):Promise<boolean>;
}
