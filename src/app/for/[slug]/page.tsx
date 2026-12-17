import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { GateForm } from "@/components/gate-form";
import { SampleTable } from "@/components/sample-table";
import { SiteFooter, SiteHeader } from "@/components/site";
import { checkWorkEmail, gateMessage } from "@/lib/email";
import { publicOrigin } from "@/lib/origin";
import { getSample, getSampleMeta, recordView } from "@/lib/samples";
import { readUnlock } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sample = await getSampleMeta(slug.toLowerCase());
  if (!sample) return { title: "Sample not found | Firecrawl" };
  const origin = await publicOrigin();
  return {
    metadataBase: new URL(origin),
    title: sample.ogTitle,
    description: sample.description,
    robots: { index: false, follow: false },
    openGraph: {
      title: sample.ogTitle,
      description: sample.description,
      siteName: "Firecrawl",
      type: "website",
      url: `/for/${sample.slug}`,
      images: [{ url: `/api/og/${sample.slug}`, width: 1200, height: 630, alt: sample.ogTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: sample.ogTitle,
      description: sample.description,
      images: [`/api/og/${sample.slug}`],
    },
  };
}

export default async function SamplePage({ params, searchParams }: Props) {
  const { slug: raw } = await params;
  const slug = raw.toLowerCase();
  if (slug !== raw) redirect(`/for/${slug}`);
  const meta = await getSampleMeta(slug);
  if (!meta) notFound();
  const session = await readUnlock();
  const stillAllowed = session
    ? checkWorkEmail(session.email, meta.allowedDomains, meta.company).ok && session.slugs.includes(meta.slug)
    : false;

  if (!stillAllowed || !session) {
    const query = await searchParams;
    const message = gateMessage(typeof query.e === "string" ? query.e : "", meta.company);
    return (
      <div className="page locked">
        <SiteHeader />
        <div className="locked-stage">
          <div className="teaser" aria-hidden="true">
            <div className="teaser-head">
              <span className="skel skel-badge" />
              <span className="skel skel-title" />
              <span className="skel skel-line" />
              <span className="skel skel-line short" />
            </div>
            <div className="teaser-kpis">
              <span className="skel skel-kpi" />
              <span className="skel skel-kpi" />
              <span className="skel skel-kpi" />
            </div>
            <div className="teaser-table">
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} className="skel skel-row" style={{ width: `${92 - (index % 4) * 8}%` }} />
              ))}
            </div>
          </div>
          <div className="gate-wrap">
            <section className="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
              <p className="badge">
                <span className="badge-dot" />
                Prepared for {meta.company} · Built with Firecrawl
              </p>
              <h1 id="gate-title">Enter your work email to view</h1>
              <p className="gate-copy">{meta.title}</p>
              <GateForm slug={meta.slug} initialError={message} />
            </section>
          </div>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const sample = await getSample(slug);
  if (!sample) notFound();
  const h = await headers();
  await recordView({
    slug,
    email: session.email,
    userAgent: h.get("user-agent") ?? "",
    referrer: h.get("referer") ?? "",
  });

  return (
    <div className="page">
      <SiteHeader
        trailing={
          <form action="/api/lock" method="post">
            <input type="hidden" name="slug" value={sample.slug} />
            <button className="text-button" type="submit">
              Lock
            </button>
          </form>
        }
      />
      <main className="sheet">
        <header className="exec">
          <p className="badge">
            <span className="badge-dot" />
            Prepared for {sample.company}
          </p>
          <h1>{sample.title}</h1>
          <div className="summary">
            <p>{sample.summary.replace(/\s*\n+\s*/g, " ").trim()}</p>
          </div>
          <p className="who">Opened as {session.email}</p>
        </header>
        <ul className="kpis">
          {sample.kpis.map((kpi) => (
            <li key={kpi.label}>
              <span className="kpi-value">{kpi.value}</span>
              <span className="kpi-label">{kpi.label}</span>
            </li>
          ))}
        </ul>
        <SampleTable
          columns={sample.columns}
          rows={sample.rows}
          filterKey={sample.filterKey}
          subject={sample.company}
          slug={sample.slug}
          snapshotDate={sample.snapshotDate}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
