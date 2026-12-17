import { ImageResponse } from "next/og";
import { renderHomeCard } from "@/lib/og-card";

export const runtime = "nodejs";
export const alt = "Firecrawl Samples";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(await renderHomeCard(), { ...size });
}
