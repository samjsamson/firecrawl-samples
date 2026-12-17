import { NextResponse } from "next/server";
import { checkWorkEmail } from "@/lib/email";
import {
  assertSameOrigin,
  assertSize,
  clientIp,
  clip,
  HttpError,
  isHttps,
  jsonError,
  readJson,
  wantsJson,
} from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getSampleMeta, recordUnlock } from "@/lib/samples";
import { readUnlock, signUnlock, UNLOCK_COOKIE, UNLOCK_MAX_AGE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function payload(req: Request): Promise<{ slug: string; email: string }> {
  assertSize(req, 20_000);
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await readJson(req, 20_000)) as { slug?: unknown; email?: unknown };
    return { slug: String(body?.slug ?? ""), email: String(body?.email ?? "") };
  }
  const form = await req.formData();
  return { slug: String(form.get("slug") ?? ""), email: String(form.get("email") ?? "") };
}

function cookie(res: NextResponse, value: string, req: Request) {
  res.cookies.set({
    name: UNLOCK_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(req),
    path: "/",
    maxAge: UNLOCK_MAX_AGE,
  });
  return res;
}

export async function POST(req: Request) {
  const json = wantsJson(req);
  let slug = "";
  try {
    assertSameOrigin(req);
    const ip = clientIp(req);
    if (!rateLimit(`unlock:ip:${ip}`, 40, 15 * 60 * 1000)) {
      throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
    }
    const { slug: rawSlug, email: rawEmail } = await payload(req);
    slug = rawSlug.trim().toLowerCase();
    if (!SLUG_RE.test(slug)) throw new HttpError(404, "This sample doesn’t exist.");
    const sample = await getSampleMeta(slug);
    if (!sample) throw new HttpError(404, "This sample doesn’t exist.");
    const emailKey = rawEmail.trim().toLowerCase().slice(0, 254) || "blank";
    if (!rateLimit(`unlock:email:${emailKey}`, 12, 60 * 60 * 1000)) {
      throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
    }
    const verdict = checkWorkEmail(rawEmail, sample.allowedDomains, sample.company);
    if (!verdict.ok) {
      if (json) return Response.json({ ok: false, code: verdict.code, error: verdict.error }, { status: 400 });
      return NextResponse.redirect(new URL(`/for/${slug}?e=${verdict.code}`, req.url), 303);
    }
    const existing = await readUnlock();
    const slugs =
      existing && existing.email === verdict.email
        ? Array.from(new Set([...existing.slugs, slug]))
        : [slug];
    const token = await signUnlock(verdict.email, slugs);
    await recordUnlock({
      slug,
      email: verdict.email,
      company: sample.company,
      userAgent: req.headers.get("user-agent") ?? "",
      referrer: clip(req.headers.get("referer") ?? req.headers.get("referrer") ?? ""),
    });
    if (json) return cookie(NextResponse.json({ ok: true }), token, req);
    return cookie(NextResponse.redirect(new URL(`/for/${slug}`, req.url), 303), token, req);
  } catch (error) {
    if (!json && error instanceof HttpError && error.status === 429 && SLUG_RE.test(slug)) {
      return NextResponse.redirect(new URL(`/for/${slug}?e=rate`, req.url), 303);
    }
    return jsonError(error);
  }
}
