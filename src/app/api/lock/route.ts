import { NextResponse } from "next/server";
import { assertSameOrigin, assertSize, isHttps, jsonError, wantsJson } from "@/lib/http";
import { readUnlock, signUnlock, UNLOCK_COOKIE, UNLOCK_MAX_AGE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    assertSize(req, 20_000);
    const form = await req.formData();
    const slug = String(form.get("slug") ?? "").trim().toLowerCase();
    const existing = await readUnlock();
    const res = wantsJson(req)
      ? NextResponse.json({ ok: true })
      : NextResponse.redirect(new URL(slug ? `/for/${slug}` : "/", req.url), 303);
    if (!existing) {
      res.cookies.set({ name: UNLOCK_COOKIE, value: "", path: "/", maxAge: 0, httpOnly: true, sameSite: "lax" });
      return res;
    }
    const slugs = existing.slugs.filter((item) => item !== slug);
    if (slugs.length === 0) {
      res.cookies.set({
        name: UNLOCK_COOKIE,
        value: "",
        path: "/",
        maxAge: 0,
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps(req),
      });
      return res;
    }
    res.cookies.set({
      name: UNLOCK_COOKIE,
      value: await signUnlock(existing.email, slugs),
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps(req),
      path: "/",
      maxAge: UNLOCK_MAX_AGE,
    });
    return res;
  } catch (error) {
    return jsonError(error);
  }
}
