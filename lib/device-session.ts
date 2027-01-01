import type {Guest} from "./protocol";
type Device={id:string;key:CryptoKey;publicKey:string};
let dbPromise:Promise<IDBDatabase>|undefined;
let registering:Promise<void>|undefined;
const nameKey="bt-remembered-name";
const base64=(bytes:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open("bt-device-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("device");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Device storage is blocked"));});return dbPromise;}
async function read():Promise<Device|undefined>{const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction("device","readonly").objectStore("device").get("current");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function save(device:Device){const d=await db();return new Promise<Device>((resolve,reject)=>{const tx=d.transaction("device","readwrite"),store=tx.objectStore("device"),r=store.get("current");let chosen=device;
 r.onsuccess=()=>{const existing=r.result as Device|undefined;if(existing?.id===device.id)chosen=existing;else store.put(device,"current");};
 tx.oncomplete=()=>resolve(chosen);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
async function post(data:unknown){const r=await fetch("/api/session/device",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error("Device recovery unavailable");return r.json();}
export function rememberedName(){try{return localStorage.getItem(nameKey)||"";}catch{return "";}}
export function rememberGuest(guest:Guest){
 try{localStorage.setItem(nameKey,guest.name);}catch{}
 if(!globalThis.crypto?.subtle||!globalThis.indexedDB)return Promise.resolve();
 if(registering)return registering;
 registering=(async()=>{let device=await read();if(device?.id!==guest.id){const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);device={id:guest.id,key:pair.privateKey,publicKey:base64(await crypto.subtle.exportKey("raw",pair.publicKey))};device=await save(device);}
 // Registration is immutable server-side. Keep signing key non-exportable in IndexedDB.
 await post({action:"register",key:device.publicKey});
 })().catch(()=>{}).finally(()=>{registering=undefined;});
 return registering;
}
export async function loadGuestSession():Promise<Guest|null>{
 const r=await fetch("/api/session",{cache:"no-store",signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error("Couldn't check your guest session");
 const data=await r.json();
 if(data.guest){void rememberGuest(data.guest);return data.guest;}
 try{
  const device=await read();if(!device)return null;
  const {nonce}=await post({action:"challenge",id:device.id});
  const signature=base64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},device.key,new TextEncoder().encode("bt.device.recovery.v1|"+device.id+"|"+nonce)));
  const restored=await post({action:"recover",id:device.id,nonce,signature});
  if(restored.guest){void rememberGuest(restored.guest);return restored.guest;}
 }catch{}
 return null;
}
