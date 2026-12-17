# Firecrawl Samples

**Work-email-gated sample pages for structured web data, built with [Firecrawl](https://firecrawl.dev).**

Firecrawl Samples turns a scrape into a shareable, branded page for one account. You post a JSON payload of rows extracted with Firecrawl, and the app publishes `/for/<slug>`: a page that previews as a branded card in LinkedIn and Slack, asks for a work email on an approved domain, and then opens a searchable, sortable, exportable table where every row keeps its exact source URL.

> All companies, domains, and figures in the seed data are fictional and exist only to demo the app.

## Features

- **Branded link previews** – each sample gets a dynamic 1200×630 Open Graph image (`/api/og/:slug`).
- **Work-email gate** – free inboxes (Gmail, Outlook, iCloud, and ~50 more) are rejected, and only the sample's `allowedDomains` (plus your own `INTERNAL_EMAIL_DOMAINS`) get through. Unlocks are stored in an HttpOnly signed session cookie and rate-limited.
- **Live data table** – search, filter by a chosen column, sort, and export to CSV. Supports two shapes:
  - a **pricing tracker** (company, plan, price, billing, allowance, seats, highlights, source), and
  - **custom labeled columns** (`text`, `url`, `mono`, `date`) for feeds, audits, and any other extraction.
- **Publishing API** – `POST /api/samples` creates or replaces a sample with one bearer-authenticated call.
- **Admin console** – `/admin` lists samples, shows the open log, and has a form + ready-made `curl` to publish.
- **Open tracking & alerts** – every unlock and view is logged with user agent and referrer, and an optional Slack webhook gets "sample created" and "sample opened" messages.
- **Zero-config local DB** – runs on embedded [PGlite](https://pglite.dev) when `DATABASE_URL` is unset, and on any Postgres in production.

## Demo samples

| Route | Shape | What it shows |
| --- | --- | --- |
| `/for/northstar-logistics` | Pricing tracker | 12 plans across a fictional shipping platform and three fictional competitors |
| `/for/meridian-bio` | Labeled columns | 8 trial registrations, readouts, and regulatory items from four fictional sources |

Both are seeded by `migrations/001_init.sql`, and the same payloads live in `data/` for use with the API. Their allowed domains end in `.example`, so set `INTERNAL_EMAIL_DOMAINS` to your own domain to open them locally.

## Architecture

```
Firecrawl scrape / extract ──► JSON rows ──► POST /api/samples ──► Postgres (or PGlite)
                                                                       │
          LinkedIn / Slack preview ◄── /api/og/:slug ◄─────────────────┤
          Prospect ──► /for/:slug ──► work-email gate ──► /api/unlock ─┴─► table + open log ──► Slack webhook (optional)
```

- **Next.js 15 (App Router) + React 19 + TypeScript**, server components for data and a few client components (`gate-form`, `sample-table`, `admin-console`).
- **`src/lib/samples.ts`** – validation and normalization of payloads (slugs, domains, URLs, KPIs, columns) and all reads/writes.
- **`src/lib/db.ts`** – `pg` pool when `DATABASE_URL` is set, else PGlite with the SQL migrations applied on first use.
- **`src/lib/session.ts`** – HMAC-signed session cookies; the signing secret is generated once and stored in the database.
- **`src/lib/email.ts`** – email normalization, free-webmail list, and domain matching (subdomains included).
- **`scripts/migrate.mjs`** – applies `migrations/*.sql` once each under an advisory lock after `next build`.

```
src/
  app/            routes: /, /for/[slug], /admin, /api/{samples,unlock,lock,og/[slug],admin/*}
  components/     gate form, sample table, admin console, site chrome
  lib/            db, samples, session, email, rate limit, Slack, OG card
migrations/       SQL schema + fictional seed data
data/             example POST payloads
public/brand/     wordmark
```

## Local setup

Requires Node.js 20+.

```bash
git clone https://github.com/samjsamson/firecrawl-samples.git
cd firecrawl-samples
cp .env.example .env.local    # then set ADMIN_API_KEY and INTERNAL_EMAIL_DOMAINS
npm install
npm run dev                   # http://localhost:3000
```

Open `http://localhost:3000/for/northstar-logistics` and unlock it with an address on a domain listed in `INTERNAL_EMAIL_DOMAINS`. Open `/admin` with your `ADMIN_API_KEY` to publish and see opens.

Other scripts: `npm run build`, `npm start`, `npm run typecheck`, `npm run migrate`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | No | Public origin for links, OG images, and Slack messages. Derived from the request host when empty. |
| `ADMIN_API_KEY` | Yes, for publishing | Bearer key for `POST /api/samples`, `GET /api/admin/opens`, and `/admin`. |
| `SLACK_OPEN_WEBHOOK_URL` | No | Slack incoming webhook for create/open alerts. |
| `INTERNAL_EMAIL_DOMAINS` | No | Comma-separated team domains: always allowed, never alerted. |
| `DATABASE_URL` | Production | Postgres connection string. Empty = embedded PGlite. |
| `DATABASE_URL_UNPOOLED` | No | Direct connection used by migrations when `DATABASE_URL` is pooled. |
| `REQUIRE_DATABASE_URL` | No | `true` makes the server refuse to start queries without `DATABASE_URL`. |

## API

### `POST /api/samples`

```bash
curl -X POST "$PUBLIC_BASE_URL/api/samples" \
  -H "Authorization: Bearer $ADMIN_API_KEY" \
  -H "Content-Type: application/json" \
  -d @data/meridian-bio.json
```

A minimal pricing payload:

```json
{
  "slug": "acme",
  "company": "Acme Analytics",
  "title": "BI Pricing Tracker",
  "snapshotDate": "2026-12-17",
  "allowedDomains": ["acme.example"],
  "rows": [
    {
      "company": "Acme Analytics",
      "plan": "Pro",
      "price": "$20",
      "billing": "per user / month",
      "allowance": "10 dashboards",
      "seats": "Up to 5",
      "highlights": "Scheduled reports · CSV export",
      "sourceUrl": "https://www.acme.example/pricing",
      "fetchedDate": "2026-12-17"
    }
  ]
}
```

Add a `columns` array (`{ "key", "label", "kind" }`) and an optional `filterKey` to publish any labeled-row shape instead (see `data/meridian-bio.json`). `ogTitle`, `description`, `summary`, `kpis`, and `createdBy` are optional, and snake_case aliases are accepted. Posting an existing slug replaces that sample.

```json
{ "ok": true, "slug": "acme", "path": "/for/acme", "url": "/for/acme", "created": true }
```

### `GET /api/admin/opens`

Same bearer key (or the admin session cookie). Optional `?slug=` and `?limit=` (max 200). Returns the unlock/view log as JSON.

## Deployment

Works on any Node host that runs Next.js (Vercel, Render, Fly.io, Railway, or a container):

1. Provision Postgres and set `DATABASE_URL` (and `DATABASE_URL_UNPOOLED` if you use a pooler), plus `REQUIRE_DATABASE_URL=true`.
2. Set `ADMIN_API_KEY`, `PUBLIC_BASE_URL`, and optionally `SLACK_OPEN_WEBHOOK_URL` and `INTERNAL_EMAIL_DOMAINS`.
3. Build with `npm run build` (runs `next build`, then applies pending migrations) and start with `npm start`.

Pages under `/for/*`, `/admin`, and the API send `Cache-Control: private, no-store` so gated data is never cached by a CDN.

## License

MIT
