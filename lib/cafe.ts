import { z } from "zod";
import { idSchema, messageSchema } from "./validation";
import type { Message } from "./protocol";

const table = z.number().int().min(1).max(4);
const shortText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]*$/);
const kind = z.enum(["book", "notice"]);
export const cafeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cat"), wave: z.boolean() }),
  z.object({
    type: z.literal("vote"),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    choice: z.union([z.literal(0), z.literal(1)]),
  }),
  z.object({ type: z.literal("post"), kind, text: shortText(180).min(3), chess: z.boolean() }),
  z.object({ type: z.literal("page"), kind, page: z.number().int().min(0).max(24) }),
  z.object({ type: z.literal("erase"), id: idSchema }),
  z.object({ type: z.literal("report"), id: idSchema }),
  z.object({ type: z.literal("favorite"), seat: z.number().int().min(0).max(5).nullable() }),
  z.object({ type: z.literal("reset") }),
  z.object({ type: z.literal("play"), share: z.boolean(), waiting: idSchema.nullable() }),
  z.object({ type: z.literal("watch"), game: idSchema, watching: z.boolean() }),
  z.object({ type: z.literal("challenge"), target: idSchema, share: z.boolean() }),
  z.object({ type: z.literal("respond"), invite: idSchema, accept: z.boolean(), share: z.boolean() }),
  z.object({ type: z.literal("sit"), table }),
  z.object({ type: z.literal("stand"), token: idSchema }),
  z.object({ type: z.literal("configure"), token: idSchema, name: shortText(32), closed: z.boolean() }),
  z.object({ type: z.literal("say"), token: idSchema, text: messageSchema.shape.text }),
  z.object({ type: z.literal("flag"), id: idSchema }),
]);
export type CafeAction = z.infer<typeof cafeSchema>;
export type TableView = {
  id: number;
  name: string;
  closed: boolean;
  unavailable: boolean;
  occupants: string[];
};
export type Passport = { days: number; last: string; games: number; favorite: number | null };
export type Entry = {
  id: string;
  guest: string;
  name: string;
  text: string;
  created: number;
  chess: boolean;
};
export type Entries = { items: Entry[]; page: number; pages: number };
export type CafeView = {
  passport?: Passport;
  cat?: { text: string; until: number };
  book: Entries;
  notice: Entries;
  poll: { day: string; question: string; options: string[]; choice?: number; results?: number[] };
  now: number;
  invite?: { id: string; from: string; name: string };
  occupied: boolean;
  match?: { id: string; players: string[]; white: string; black: string; endsAt: number; watchers: number };
  tables: TableView[];
  seat: { table: number; token: string; messages: Message[] } | null;
};
export type SendCafe = (action: CafeAction, done?: () => void) => void;
export function tableX(id: number) {
  return 0.14 + (id - 1) * 0.24;
}
