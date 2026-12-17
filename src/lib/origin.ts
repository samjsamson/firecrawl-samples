import "server-only";
import { headers } from "next/headers";

export async function publicOrigin(): Promise<string> {
  const fromEnv = process.env.PUBLIC_BASE_URL?.trim() || "";
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv.replace(/\/$/, "");
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0]!.trim();
  const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = forwarded || (local ? "http" : "https");
  return `${proto}://${host}`;
}
