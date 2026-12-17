import { requireAdmin } from "@/lib/admin";
import { assertSize, clientIp, jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { createdByName, sampleCreatedText } from "@/lib/sample-notice";
import { publishSample } from "@/lib/samples";
import { notifySlack } from "@/lib/slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    assertSize(req, 700_000);
    await requireAdmin(req, true);
    if (!rateLimit(`publish:${clientIp(req)}`, 30, 60 * 60 * 1000)) {
      return Response.json({ ok: false, error: "Too many publishes. Try again later." }, { status: 429 });
    }
    const body = await readJson(req, 700_000);
    const result = await publishSample(body);
    if (result.created) {
      const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
      const createdBy = createdByName(record.createdBy, record.created_by);
      try {
        const origin = new URL(req.url).origin;
        await notifySlack(sampleCreatedText(createdBy, origin, result.path));
      } catch {
        console.error("slack notify failed");
      }
    }
    return Response.json({ ok: true, slug: result.slug, path: result.path, url: result.path, created: result.created });
  } catch (error) {
    return jsonError(error);
  }
}
