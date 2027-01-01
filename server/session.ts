import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { idSchema } from "../lib/validation";
export function signSession(id: string, secret: string, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ id, exp: now + 365 * 86400000 })).toString("base64url");
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
}
export function readSession(token: string | undefined, secret: string, now = Date.now()): string | null {
  if (!token || token.length > 512) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const expected = createHmac("sha256", secret).update(parts[0]).digest();
  const actual = Buffer.from(parts[1], "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[0], "base64url").toString());
    return idSchema.safeParse(p.id).success && Number.isFinite(p.exp) && p.exp > now ? p.id : null;
  } catch { return null; }
}
export function cookieToken(req: IncomingMessage) {
  return req.headers.cookie?.split(";").map(s => s.trim()).find(s => s.startsWith("bt_session="))?.slice(11);
}
export function newId() { return randomUUID(); }
export function sessionCookie(token: string, secure: boolean) {
  return "bt_session=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000" + (secure ? "; Secure" : "");
}
