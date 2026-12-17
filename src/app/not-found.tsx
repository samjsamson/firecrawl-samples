import { SiteFooter, SiteHeader } from "@/components/site";

export default function NotFound() {
  return (
    <div className="page">
      <SiteHeader />
      <main className="hero">
        <p className="kicker">Sample</p>
        <h1>This link doesn’t open.</h1>
        <p className="lede">Ask the person who sent it for a fresh link.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
