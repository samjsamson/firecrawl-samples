import type { Metadata } from "next";
import { AdminConsole } from "@/components/admin-console";
import { SiteFooter, SiteHeader } from "@/components/site";
import { listOpens, listSamples } from "@/lib/samples";
import { readAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Samples admin | Firecrawl",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const authed = await readAdmin();
  const samples = authed ? await listSamples() : [];
  const opens = authed ? await listOpens(100) : [];
  return (
    <div className="page">
      <SiteHeader />
      <main className="sheet">
        <AdminConsole authed={authed} samples={samples} opens={opens} />
      </main>
      <SiteFooter />
    </div>
  );
}
