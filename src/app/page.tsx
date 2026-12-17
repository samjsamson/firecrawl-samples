import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Firecrawl Samples",
  description: "Private sample pages, prepared with Firecrawl and opened with a work email.",
};

const steps = [
  {
    n: "01",
    title: "Branded preview",
    body: "The link renders a Firecrawl card in LinkedIn and Slack before anyone opens it.",
  },
  {
    n: "02",
    title: "Work-email gate",
    body: "One field. Free inboxes stop. The account’s own domain walks through.",
  },
  {
    n: "03",
    title: "A live table",
    body: "Search, filter, sort, and export. Every row keeps the page it was fetched from.",
  },
];

export default function HomePage() {
  return (
    <div className="page">
      <SiteHeader trailing={<a href="/admin">Reps</a>} />
      <main className="hero">
        <p className="kicker">Firecrawl Samples</p>
        <h1>A private page for one account.</h1>
        <p className="lede">
          Share a link. The preview carries the brand. The dataset stays behind a work email.
        </p>
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.n}>
              <span>{step.n}</span>
              <h2>{step.title}</h2>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </main>
      <SiteFooter />
    </div>
  );
}
