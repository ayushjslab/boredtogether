export const ROOM_CAPACITY = 40;
export const ROOM_FULL = "The café is full. Please try again when a seat opens.";
export function roomCapacity(value?: string) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 2 ? Math.min(n, ROOM_CAPACITY) : ROOM_CAPACITY;
}
export const avatars = ["peach", "mint", "lilac", "sky", "gold", "rose"] as const;
export type Avatar = typeof avatars[number];
export const moods = ["Just bored", "Can't sleep", "Want to talk", "Working", "Curious", "Just chilling"] as const;
export const objects = ["tree", "house", "bench", "rock", "flower", "creature", "pond", "lantern", "mushroom", "path", "campfire", "fountain"] as const;
export type WorldObject = typeof objects[number];
export const reactions = ["👋", "❤️", "😂", "👏", "✨"] as const;
export type Reaction = typeof reactions[number];
export type Guest = { id: string; name: string; avatar: Avatar; mood: string; country?: string };
export type Person = Guest & { x: number; y: number; seat: number | null; typing: boolean };
export type ChatChannel = "general" | "adult";
export type Message = { source?:"book"|"notice"|"table"; id: string; author: Guest; text: string; created: number; replyTo: string | null; reactions: Record<string, string[]>; mentions?: string[]; channel?:ChatChannel };
export type Placement = { x: number; y: number; type: WorldObject };
export type World = { date: string; placements: Placement[]; contributed?: boolean };
export type MiniGameType = "memory-garden" | "signal-hunt" | "cafe-quiz";
export type MiniGameView =
 | {type:"memory-garden"; cards:(WorldObject|null)[]; matched:number[]; open:number[]; attempts:number; locked:boolean}
 | {type:"signal-hunt"; round:number; found:number; tries:number; guesses:{index:number;distance:number}[]; feedback:string; nextAt:number}
 | {type:"cafe-quiz"; round:number; roundEnds:number; question:string; choices:string[]; score:number; selected?:number; voteCount:number; revealed:boolean; correct?:number; winning?:number; explanation?:string};
export type ActivityType = "mystery-button" | "crowd-control" | "collective-world" | "room-mystery" | "great-divide" | MiniGameType;
export type Activity = { id: string; type: ActivityType; starts: number; ends: number; title: string; description: string; options: string[]; counts: number[]; selected?: number; joined: boolean; result?: string; step?: number; position?: number; crowd?: { level: number; key: boolean; escaped: boolean; feedback: string; roundEnds: number }; placementsRemaining?: number; placements?: Placement[]; clues?: string[]; revealed?: boolean; votesVisible: boolean; effect?: number; mini?: MiniGameView; participants?: number };
export type Topic = { id: string; text: string; votes: number; voted: boolean };
export type ChessColor = "w" | "b";
export type ChessView = {
  opponentId?:string; spectators?:number;
  id: string;
  fen: string;
  status: "waiting" | "playing" | "finished";
  white: {name:string; connected:boolean} | null;
  black: {name:string; connected:boolean} | null;
  me: ChessColor | null;
  turn: ChessColor;
  check: boolean;
  lastMove?: {from:string; to:string};
  result?: string;
  endsAt?: number;
  reconnectUntil?: number;
};
export type RoomState = { cafe?:import("./cafe").CafeView; capacity: number; environment: "day" | "night"; notes: {id:string;text:string}[]; topics: Topic[]; blocked: string[]; people: Person[]; mentionable:Guest[]; channel:ChatChannel; messages: Message[]; bored: { votes: number; required: number; voted: boolean; cooldownUntil: number; preferred?: ActivityType; preferences?: Partial<Record<ActivityType,number>> }; activity: Activity | null; chess: ChessView | null; world: World; nextEvent: number | null };
export type Ack = (result: { ok: boolean; error?: string }) => void;
export interface ClientEvents {
  "cafe:action": (action:import("./cafe").CafeAction,ack:Ack)=>void;
  "feedback:submit": (text: string, ack: Ack) => void;
  "note:submit": (text: string, ack: Ack) => void;
  "topic:submit": (text: string, ack: Ack) => void;
  "topic:vote": (id: string, ack: Ack) => void;
  "chat:switch": (data:{channel:ChatChannel;adultConsent?:boolean},ack:Ack)=>void;
  "chat:send": (data: { text: string; channel?:ChatChannel; replyTo?: string; mentionIds?:string[] }, ack: Ack) => void;
  "chat:react": (data: { id: string; emoji: Reaction }, ack: Ack) => void;
  "chat:typing": (typing: boolean) => void;
  "user:block": (id: string, ack: Ack) => void;
  "user:unblock": (id: string, ack: Ack) => void;
  "report:send": (data: { id: string; reason: string }, ack: Ack) => void;
  "avatar:move": (data: { x: number; y: number; seat?: number | null }, ack: Ack) => void;
  "avatar:update": (data: { name: string; avatar: Avatar; mood: string; country?:string }, ack: Ack) => void;
  "avatar:gesture": (data: { emoji: Reaction; target?: string }, ack: Ack) => void;
  "activity:solo": (type: ActivityType, ack: Ack) => void;
  "presence:heartbeat": () => void;
  "bored:toggle": (ack: Ack) => void;
  "bored:choose": (type: ActivityType, ack: Ack) => void;
  "activity:join": (ack: Ack) => void;
  "activity:action": (data: { option?: number; activityId?: string; round?: number; x?: number; y?: number; type?: WorldObject }, ack: Ack) => void;
  "chess:join": (ack: Ack) => void;
  "chess:leave": (ack: Ack) => void;
  "chess:move": (data: {gameId:string; from:string; to:string; promotion?:"q"|"r"|"b"|"n"}, ack: Ack) => void;
  "world:contribute": (data: Placement, ack: Ack) => void;
}
export interface ServerEvents {
  "chat:mention": (data:{messageId:string;from:string;channel:ChatChannel}) => void;
  "social:changed": () => void;
  "room:state": (state: RoomState) => void;
  "room:notice": (text: string) => void;
  "avatar:gesture": (data: { from: string; emoji: Reaction; target?: string }) => void;
}
export const threshold = (n: number) => Math.max(2, Math.ceil(n * 0.35));
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
