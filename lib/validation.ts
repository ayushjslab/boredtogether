import { z } from "zod";
import { countryCodes } from "./countries";
import { avatars, moods, objects, reactions } from "./protocol";
export const idSchema = z.string().uuid();
export const profileSchema = z.object({ name: z.string().trim().min(2).max(20).regex(/^[\p{L}\p{N} _-]+$/u), avatar: z.enum(avatars), mood: z.union([z.literal(""), z.enum(moods)]), country:z.string().refine(s=>s==="" || (countryCodes as readonly string[]).includes(s)).optional() });
export const placementSchema = z.object({ x: z.number().int().min(0).max(9), y: z.number().int().min(0).max(5), type: z.enum(objects) });
export const messageSchema = z.object({ text: z.string().trim().min(1).max(500).refine(s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)), replyTo: idSchema.optional() });
export const moveSchema = z.object({ x: z.number().finite().min(0.04).max(0.96), y: z.number().finite().min(0.48).max(0.92), seat: z.number().int().min(0).max(5).nullable().optional() });
export const reactionSchema = z.enum(reactions);
