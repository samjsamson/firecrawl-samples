import "server-only";
import { HttpError, assertSameOrigin } from "./http";
import { readAdmin, safeEqual } from "./session";

export function adminKey(): string {
  return process.env.ADMIN_API_KEY?.trim() ?? "";
}

export async function requireAdmin(req: Request, write: boolean): Promise<void> {
  const expected = adminKey();
  if (!expected) throw new HttpError(503, "The admin key isn’t configured yet.");
  const header = req.headers.get("authorization") ?? "";
  if (header) {
    const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
    if (!match || !safeEqual(match[1], expected)) throw new HttpError(401, "Unauthorized");
    return;
  }
  if (!(await readAdmin())) throw new HttpError(401, "Unauthorized");
  if (write) assertSameOrigin(req);
}
