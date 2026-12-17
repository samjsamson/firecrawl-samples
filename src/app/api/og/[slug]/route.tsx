import { ImageResponse } from "next/og";
import { renderSampleCard } from "@/lib/og-card";
import { getSampleMeta } from "@/lib/samples";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const sample = await getSampleMeta(slug.toLowerCase());
  if (!sample) return new Response("Not found", { status: 404 });
  const image = new ImageResponse(
    await renderSampleCard({
      company: sample.company,
      title: sample.title.length > 80 ? sample.ogTitle.replace(/\s*\|\s*Firecrawl\s*$/i, "") : sample.title,
      snapshotDate: sample.snapshotDate,
    }),
    { width: 1200, height: 630 },
  );
  image.headers.set("cache-control", "public, max-age=300");
  return image;
}
