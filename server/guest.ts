import {randomInt,randomUUID} from "node:crypto";
import {avatars,type Guest} from "../lib/protocol";
const names=["Moss","Pebble","Cedar","Cloud","Maple","Dusk","Fern","Puddle","Clover","Rain","Willow","Juniper","Sparrow","Hazel","Moon","Acorn"];
export function newGuest(name:string|undefined,allocate:(name:string)=>string):Guest {
 return {id:randomUUID(),name:allocate(name || names[randomInt(names.length)]+" "+randomInt(100,1000)),avatar:avatars[randomInt(avatars.length)],mood:""};
}
