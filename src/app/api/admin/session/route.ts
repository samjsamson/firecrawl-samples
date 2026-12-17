import { NextResponse } from "next/server";
import { adminKey } from "@/lib/admin";
import { assertSameOrigin, assertSize, clientIp, HttpError, isHttps, jsonError, readJson, wantsJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { ADMIN_COOKIE, ADMIN_MAX_AGE, safeEqual, signAdmin } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const json = wantsJson(req);
  try {
    assertSameOrigin(req);
    assertSize(req, 8_000);
    if (!rateLimit(`admin:${clientIp(req)}`, 8, 15 * 60 * 1000)) {
      throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
    }
    const expected = adminKey();
    if (!expected) throw new HttpError(503, "The admin key isn’t configured yet.");
    let provided = "";
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      const body = (await readJson(req, 8_000)) as { key?: unknown };
      provided = typeof body?.key === "string" ? body.key.trim() : "";
    } else {
      const form = await req.formData();
      provided = String(form.get("key") ?? "").trim();
    }
    if (!provided || !safeEqual(provided, expected)) throw new HttpError(401, "That key doesn’t match.");
    const token = await signAdmin(expected);
    const res = json
      ? NextResponse.json({ ok: true })
      : NextResponse.redirect(new URL("/admin", req.url), 303);
    res.cookies.set({
      name: ADMIN_COOKIE,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps(req),
      path: "/",
      maxAge: ADMIN_MAX_AGE,
    });
    return res;
  } catch (error) {
    return jsonError(error);
  }
}
