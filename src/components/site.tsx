export function SiteHeader({ trailing }: { trailing?: React.ReactNode }) {
  return (
    <header className="site-header">
      <a className="brand" href="/">
        <img src="/brand/wordmark.svg" alt="Firecrawl" />
      </a>
      <div className="header-trail">{trailing}</div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a href="https://firecrawl.dev">Built with Firecrawl</a>
    </footer>
  );
}
