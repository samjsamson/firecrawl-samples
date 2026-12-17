import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

export const UNLOCK_COOKIE = "fc_sample";
export const ADMIN_COOKIE = "fc_admin";
export const UNLOCK_MAX_AGE = 60 * 60 * 24 * 30;
export const ADMIN_MAX_AGE = 60 * 60 * 12;

type UnlockPayload = { email: string; slugs: string[]; exp: number };
type AdminPayload = { role: "admin"; stamp: string; exp: number };

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

export function keyStamp(key: string): string {
  return createHash("sha256").update(key).digest("base64url").slice(0, 16);
}

async function secret(): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", [
    "session_secret",
  ]);
  if (existing[0]?.value) return existing[0].value;
  const value = randomBytes(32).toString("hex");
  await sql("insert into app_secrets (name, value) values ($1, $2) on conflict (name) do nothing", [
    "session_secret",
    value,
  ]);
  const stored = await sql<{ value: string }>("select value from app_secrets where name = $1", [
    "session_secret",
  ]);
  const saved = stored[0]?.value;
  if (!saved) throw new Error("session secret missing");
  return saved;
}

function sign(payload: object, key: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function verify<T>(token: string | undefined, key: string): T | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export async function readUnlock(): Promise<{ email: string; slugs: string[] } | null> {
  const jar = await cookies();
  const payload = verify<UnlockPayload>(jar.get(UNLOCK_COOKIE)?.value, await secret());
  if (!payload || typeof payload.email !== "string" || !Array.isArray(payload.slugs)) return null;
  if (payload.exp < Date.now()) return null;
  return { email: payload.email, slugs: payload.slugs.filter((slug) => typeof slug === "string") };
}

export async function signUnlock(email: string, slugs: string[]): Promise<string> {
  return sign({ email, slugs, exp: Date.now() + UNLOCK_MAX_AGE * 1000 }, await secret());
}

export async function readAdmin(): Promise<boolean> {
  const expected = process.env.ADMIN_API_KEY?.trim() ?? "";
  if (!expected) return false;
  const jar = await cookies();
  const payload = verify<AdminPayload>(jar.get(ADMIN_COOKIE)?.value, await secret());
  if (!payload || payload.role !== "admin" || payload.exp < Date.now()) return false;
  return safeEqual(payload.stamp, keyStamp(expected));
}

export async function signAdmin(apiKey: string): Promise<string> {
  return sign(
    { role: "admin", stamp: keyStamp(apiKey), exp: Date.now() + ADMIN_MAX_AGE * 1000 },
    await secret(),
  );
}
