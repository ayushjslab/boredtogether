import { nicknameKey } from "./nicknames";

export type MentionCandidate = {id:string;name:string};
export const MAX_MENTIONS = 5;

/** Match whole, online display names. Duplicate names require an explicitly selected guest. */
export function findMentionedGuests(text:string, people:readonly MentionCandidate[], selectedIds:readonly string[]=[]):string[] {
 const groups=new Map<string,string[]>();
 for(const p of people){const key=nicknameKey(p.name);if(key)groups.set(key,[...(groups.get(key)||[]),p.id]);}
 const names=[...groups.keys()].sort((a,b)=>b.length-a.length);
 if(!names.length)return [];
 const escaped=names.map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
 const expression=new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}_@])@(${escaped.join("|")})(?![\\p{L}\\p{M}\\p{N}_'’\\-])`,"gu");
 const normalized=text.normalize("NFKC").toLowerCase().replace(/\s+/gu," ");
 const chosen=new Set(selectedIds),result:string[]=[];
 for(const match of normalized.matchAll(expression)){
  const matches=groups.get(match[2])||[];
  const targets=matches.length===1?matches:matches.filter(id=>chosen.has(id));
  for(const id of targets)if(!result.includes(id))result.push(id);
 }
 return result;
}
