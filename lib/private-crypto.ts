import { pair, type PrivateMessage } from "./social";
export type LocalIdentity={privateKey:CryptoKey;publicKey:string};
const encoder=new TextEncoder();
function bytes(value:string):Uint8Array<ArrayBuffer> {const raw=atob(value.replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
function base64(value:ArrayBuffer|Uint8Array) {return btoa(String.fromCharCode(...new Uint8Array(value instanceof Uint8Array?value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength) as ArrayBuffer:value))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
let database:Promise<IDBDatabase>|undefined;
function db(){if(!database)database=new Promise((resolve,reject)=>{const req=indexedDB.open("bt-private-v1",1);req.onupgradeneeded=()=>{req.result.createObjectStore("identities");req.result.createObjectStore("pins");};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Close other tabs to enable encryption."));});return database;}
async function get<T>(store:string,id:string):Promise<T|undefined>{const d=await db();return new Promise((resolve,reject)=>{const q=d.transaction(store,"readonly").objectStore(store).get(id);q.onsuccess=()=>resolve(q.result as T|undefined);q.onerror=()=>reject(q.error);});}
async function add<T>(store:string,id:string,value:T):Promise<void>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(store,"readwrite");tx.objectStore(store).add(value,id);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
export async function generateIdentity():Promise<LocalIdentity>{const keys=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);return {privateKey:keys.privateKey,publicKey:base64(await crypto.subtle.exportKey("raw",keys.publicKey))};}
export async function localIdentity(id:string,registered:string|null):Promise<LocalIdentity>{
 if(!globalThis.crypto?.subtle||!globalThis.indexedDB)throw Error("Private chat requires a secure browser with local storage.");
 let identity=await get<LocalIdentity>("identities",id);
 if(!identity){if(registered)throw Error("Your encryption key is missing. Private chat requires the original browser data.");const created=await generateIdentity();try{await add("identities",id,created);}catch{}identity=await get<LocalIdentity>("identities",id);}
 if(!identity||registered&&identity.publicKey!==registered)throw Error("Your original encryption key is unavailable. Private chat is locked.");return identity;
}
export async function pinContact(self:string,contact:string,publicKey:string){const id=self+":"+contact;let pin=await get<string>("pins",id);if(!pin){try{await add("pins",id,publicKey);}catch{}pin=await get<string>("pins",id);}if(pin!==publicKey)throw Error("This friend's encryption key changed. Messages are locked for your safety.");}
export async function fingerprint(publicKey:string){const hash=await crypto.subtle.digest("SHA-256",bytes(publicKey));return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("").match(/.{1,4}/g)!.join(" ");}
export async function sharedKey(self:string,identity:LocalIdentity,peer:string,publicKey:string):Promise<CryptoKey>{
 const pub=await crypto.subtle.importKey("raw",bytes(publicKey),{name:"ECDH",namedCurve:"P-256"},false,[]);
 const secret=await crypto.subtle.deriveBits({name:"ECDH",public:pub},identity.privateKey,256);
 const material=await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveKey"]);
 const [a,b]=pair(self,peer);const info=encoder.encode(JSON.stringify(["bored-together.private.v1",a,b,self===a?identity.publicKey:publicKey,self===a?publicKey:identity.publicKey]));
 return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:encoder.encode("bored-together-v1"),info},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function aad(id:string,sender:string,recipient:string){return encoder.encode(JSON.stringify(["bored-together.private.v1",id,sender,recipient]));}
export async function encryptMessage(key:CryptoKey,sender:string,recipient:string,text:string){const id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(id,sender,recipient),tagLength:128},key,encoder.encode(text));return {action:"send" as const,id,target:recipient,iv:base64(iv),ciphertext:base64(ciphertext)};}
export async function decryptMessage(key:CryptoKey,message:PrivateMessage){const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(message.iv),additionalData:aad(message.id,message.sender,message.recipient),tagLength:128},key,bytes(message.ciphertext));return new TextDecoder("utf-8",{fatal:true}).decode(plain);}
