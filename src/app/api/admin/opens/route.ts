import { requireAdmin } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { listOpens } from "@/lib/samples";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req, false);
    const url = new URL(req.url);
    const limit = Number(url.searchParams.get("limit") ?? "100");
    const slug = url.searchParams.get("slug")?.trim().toLowerCase().slice(0, 48) || null;
    const opens = await listOpens(Number.isFinite(limit) ? limit : 100, slug);
    return Response.json({ ok: true, opens });
  } catch (error) {
    return jsonError(error);
  }
}
