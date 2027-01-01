/** Display names are public; IDs remain the authority for sessions and moderation. */
export const NICKNAME_MAX = 20;
export const NICKNAME_ERROR = "Use 2–20 letters, numbers, spaces, apostrophes, underscores or hyphens. Choose a name that isn't a café staff name.";
export const nicknamePattern = /^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N} _'’-]+$/u;
export function nicknameKey(name:string) {return name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");}
const reserved = new Set(["miso","admin","administrator","moderator","mod","system","bored together","staff","café companion","cafe companion"]);
export function reservedNickname(name:string) {return reserved.has(nicknameKey(name));}
export function tidyNickname(name:string) {return name.trim().replace(/ +/g," ");}
export function availableNickname(requested:string, taken:Iterable<string>) {
 const used=new Set([...taken].map(nicknameKey));
 const base=tidyNickname(requested);
 if(!used.has(nicknameKey(base))&&!reservedNickname(base))return base;
 // Do not reserve names permanently. Distinguish guests with the same name in this room.
 for(let n=2;;n++) {
  const suffix=` ${n}`;
  let stem=base.slice(0,NICKNAME_MAX-suffix.length).trimEnd().replace(/[\uD800-\uDBFF]$/u,"");
  const candidate=stem+suffix;
  if(!used.has(nicknameKey(candidate))&&!reservedNickname(candidate))return candidate;
 }
}
