import { NextResponse } from "next/server";
import { assertSameOrigin, isHttps, jsonError, wantsJson } from "@/lib/http";
import { ADMIN_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const res = wantsJson(req)
      ? NextResponse.json({ ok: true })
      : NextResponse.redirect(new URL("/admin", req.url), 303);
    res.cookies.set({
      name: ADMIN_COOKIE,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps(req),
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (error) {
    return jsonError(error);
  }
}
