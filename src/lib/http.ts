import "server-only";

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function jsonError(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  console.error(error instanceof Error ? error.message : "request failed");
  return Response.json({ ok: false, error: "Something went wrong." }, { status: 500 });
}

export function assertSize(req: Request, max: number) {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(len) && len > max) {
    throw new HttpError(413, "That payload is too large.");
  }
}

export async function readJson(req: Request, max: number): Promise<unknown> {
  assertSize(req, max);
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, "That payload is too large.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "The body has to be JSON.");
  }
}

export function assertSameOrigin(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return;
  if (site) throw new HttpError(403, "Open this page and try again.");
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") throw new HttpError(403, "Open this page and try again.");
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim().slice(0, 80) || "unknown";
  return req.headers.get("x-real-ip")?.slice(0, 80) || "unknown";
}

export function isHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function clip(value: string, max = 400): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function wantsJson(req: Request): boolean {
  const type = req.headers.get("content-type") ?? "";
  const accept = req.headers.get("accept") ?? "";
  return type.includes("application/json") || accept.includes("application/json");
}
