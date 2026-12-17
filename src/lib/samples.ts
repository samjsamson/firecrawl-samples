import "server-only";
import { sql, withTransaction, type Query } from "./db";
import { isProspect } from "./email";
import { HttpError, clip } from "./http";
import { notifySlack } from "./slack";
import type { ColumnKind, Kpi, OpenEvent, Sample, SampleColumn, SampleMeta, SampleRow, SampleSummary } from "./types";

export type { ColumnKind, Kpi, OpenEvent, Sample, SampleColumn, SampleMeta, SampleRow, SampleSummary };

const PRICING_COLUMNS: SampleColumn[] = [
  { key: "company", label: "Company", kind: "text" },
  { key: "plan", label: "Plan", kind: "text" },
  { key: "price", label: "Price", kind: "mono" },
  { key: "billing", label: "Billing", kind: "text" },
  { key: "altPrice", label: "Other price", kind: "mono" },
  { key: "allowance", label: "Allowance", kind: "text" },
  { key: "seats", label: "Seats", kind: "text" },
  { key: "fetchedDate", label: "Fetched", kind: "date" },
  { key: "sourceUrl", label: "Source", kind: "url" },
  { key: "highlights", label: "Highlights", kind: "text" },
];

type StoredRow = {
  company: string;
  plan: string;
  price: string;
  billing: string;
  altPrice: string;
  allowance: string;
  seats: string;
  highlights: string;
  sourceUrl: string;
  fetchedDate: string;
  cells: Record<string, string> | null;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function text(value: unknown, max: number, preserveNewlines = false): string {
  if (typeof value !== "string") return "";
  if (!preserveNewlines) return value.replace(/\s+/g, " ").trim().slice(0, max);
  return value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .trim()
    .slice(0, max);
}

function iso(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

function mapColumns(value: unknown): SampleColumn[] {
  const columns = asArray(value).flatMap((item) => {
    const column = asObject(item);
    if (!column) return [];
    const key = text(column.key, 48);
    const label = text(column.label, 80);
    const kind: ColumnKind =
      column.kind === "url" || column.kind === "mono" || column.kind === "date" ? column.kind : "text";
    return key && label ? [{ key, label, kind }] : [];
  });
  return columns.length ? columns : PRICING_COLUMNS;
}

function mapMeta(row: Record<string, unknown>): SampleMeta {
  const columns = mapColumns(row.columns);
  const requested = text(row.filter_column, 48);
  const filterKey = columns.some((column) => column.key === requested) ? requested : columns[0]?.key ?? "company";
  return {
    slug: String(row.slug ?? ""),
    company: String(row.company ?? ""),
    title: String(row.title ?? ""),
    ogTitle: String(row.og_title ?? ""),
    description: String(row.description ?? ""),
    summary: String(row.summary ?? ""),
    snapshotDate: String(row.snapshot_date ?? ""),
    allowedDomains: asArray(row.allowed_domains).map((item) => String(item)),
    kpis: asArray(row.kpis).flatMap((item) => {
      const kpi = asObject(item);
      if (!kpi) return [];
      const label = text(kpi.label, 60);
      const value = text(kpi.value, 40);
      return label && value ? [{ label, value }] : [];
    }),
    columns,
    filterKey,
  };
}

function legacyCells(row: Record<string, unknown>): Record<string, string> {
  return {
    company: String(row.company ?? ""),
    plan: String(row.plan_name ?? ""),
    price: String(row.price ?? ""),
    billing: String(row.billing ?? ""),
    altPrice: String(row.alt_price ?? ""),
    allowance: String(row.allowance ?? ""),
    seats: String(row.seats ?? ""),
    fetchedDate: String(row.fetched_date ?? ""),
    sourceUrl: String(row.source_url ?? ""),
    highlights: String(row.highlights ?? ""),
  };
}

function mapCells(row: Record<string, unknown>, columns: SampleColumn[]): SampleRow {
  const parsed = asObject(row.cells);
  if (!parsed) return { cells: legacyCells(row) };
  const cells: Record<string, string> = {};
  for (const column of columns) {
    const raw = parsed[column.key];
    cells[column.key] = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  }
  return { cells };
}

export async function getSampleMeta(slug: string): Promise<SampleMeta | null> {
  if (!SLUG_RE.test(slug)) return null;
  const rows = await sql<Record<string, unknown>>(
    `select slug, company, title, og_title, description, summary, snapshot_date, allowed_domains, kpis, columns, filter_column
     from samples where slug = $1`,
    [slug],
  );
  const row = rows[0];
  return row ? mapMeta(row) : null;
}

export async function getSample(slug: string): Promise<Sample | null> {
  const meta = await getSampleMeta(slug);
  if (!meta) return null;
  const rows = await sql<Record<string, unknown>>(
    `select company, plan_name, price, billing, alt_price, allowance, seats, highlights, source_url, fetched_date, cells
     from sample_rows where slug = $1 order by position asc`,
    [slug],
  );
  return { ...meta, rows: rows.map((row) => mapCells(row, meta.columns)) };
}

export async function listSamples(): Promise<SampleSummary[]> {
  const rows = await sql<Record<string, unknown>>(
    `select s.slug, s.company, s.title, s.snapshot_date, s.created_at,
        (select count(*) from sample_rows r where r.slug = s.slug) as row_count,
        (select count(*) from opens o where o.slug = s.slug and o.event_type = 'unlock') as unlocks
     from samples s
     order by s.created_at desc`,
  );
  return rows.map((row) => ({
    slug: String(row.slug ?? ""),
    company: String(row.company ?? ""),
    title: String(row.title ?? ""),
    snapshotDate: String(row.snapshot_date ?? ""),
    rowCount: Number(row.row_count ?? 0),
    unlocks: Number(row.unlocks ?? 0),
    createdAt: iso(row.created_at),
  }));
}

export async function listOpens(limit: number, slug?: string | null): Promise<OpenEvent[]> {
  const capped = Math.min(200, Math.max(1, limit));
  const rows = slug
    ? await sql<Record<string, unknown>>(
        `select id, slug, email, unlocked_at, user_agent, referrer, event_type
         from opens where slug = $1 order by unlocked_at desc limit $2`,
        [slug, capped],
      )
    : await sql<Record<string, unknown>>(
        `select id, slug, email, unlocked_at, user_agent, referrer, event_type
         from opens order by unlocked_at desc limit $1`,
        [capped],
      );
  return rows.map((row) => ({
    id: String(row.id ?? ""),
    slug: String(row.slug ?? ""),
    email: String(row.email ?? ""),
    unlockedAt: iso(row.unlocked_at),
    userAgent: String(row.user_agent ?? ""),
    referrer: String(row.referrer ?? ""),
    eventType: String(row.event_type ?? ""),
  }));
}

export async function recordUnlock(input: {
  slug: string;
  email: string;
  company: string;
  userAgent: string;
  referrer: string;
}) {
  await sql(
    `insert into opens (slug, email, user_agent, referrer, event_type)
     values ($1, $2, $3, $4, 'unlock')`,
    [input.slug, input.email, clip(input.userAgent), clip(input.referrer)],
  );
  if (!isProspect(input.email)) return;
  await notifySlack(`${input.company} sample unlocked by ${input.email} (/for/${input.slug})`);
}

export async function recordView(input: {
  slug: string;
  email: string;
  userAgent: string;
  referrer: string;
}) {
  try {
    await sql(
      `insert into opens (slug, email, user_agent, referrer, event_type)
       select $1, $2, $3, $4, 'view'
       where not exists (
         select 1 from opens
         where slug = $1 and email = $2 and unlocked_at > now() - interval '30 minutes'
       )`,
      [input.slug, input.email, clip(input.userAgent), clip(input.referrer)],
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "view log failed");
  }
}

function normalizeDomains(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,\s]+/) : [];
  const out: string[] = [];
  for (const item of list) {
    const domain = String(item).trim().toLowerCase().replace(/^@/, "").replace(/\.$/, "");
    if (!domain) continue;
    if (!DOMAIN_RE.test(domain)) {
      throw new HttpError(400, `“${domain.slice(0, 80)}” is not a domain.`);
    }
    if (!out.includes(domain)) out.push(domain);
    if (out.length > 20) throw new HttpError(400, "Use 20 or fewer allowed domains.");
  }
  return out;
}

function exactHttpUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return value;
  } catch {
    return null;
  }
}

function columnKey(label: string): string {
  const key = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return /^[a-z]/.test(key) ? key : `col_${key}`.replace(/_+$/g, "").slice(0, 48);
}

function inferKind(label: string): ColumnKind {
  const name = label.toLowerCase();
  if (name === "source url" || name === "listing page" || name === "primary sitemap" || name.endsWith(" url")) return "url";
  if (name === "published" || name === "fetched" || name.includes("fetched date") || name.includes("lastmod")) return "date";
  if (name.includes("crawl-delay") || name.includes("entries") || name.includes("declared") || name === "price" || name === "other price") {
    return "mono";
  }
  return "text";
}

function normalizeColumns(value: unknown): SampleColumn[] {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(400, "columns has to be an array of names.");
  if (value.length > 16) throw new HttpError(400, "A sample can have up to 16 columns.");
  const columns: SampleColumn[] = [];
  for (const item of value) {
    const record = asObject(item);
    const label = text(typeof item === "string" ? item : record?.label, 80);
    if (!label) throw new HttpError(400, "Each column needs a name.");
    const requested = text(record?.key, 48);
    const key = /^[a-z][a-z0-9_]{0,47}$/.test(requested) ? requested : columnKey(label);
    if (!key || columns.some((column) => column.key === key)) {
      throw new HttpError(400, `“${label}” needs its own column key.`);
    }
    const specified = text(record?.kind, 12);
    const kind: ColumnKind =
      specified === "url" || specified === "mono" || specified === "date" || specified === "text" ? specified : inferKind(label);
    columns.push({ key, label, kind });
  }
  if (!columns.some((column) => column.label.toLowerCase() === "source url" || column.key === "source_url")) {
    throw new HttpError(400, "Include a Source URL column.");
  }
  return columns;
}

function resolveFilter(value: unknown, columns: SampleColumn[]): string {
  const raw = text(value, 80).toLowerCase();
  if (!raw) {
    return columns.find((column) => column.label.toLowerCase() === "source")?.key ?? columns[0].key;
  }
  const match = columns.find((column) => column.key === raw || column.label.toLowerCase() === raw || column.key === columnKey(raw));
  if (!match) throw new HttpError(400, "filterColumn has to be one of the columns.");
  return match.key;
}

function cellString(value: unknown, max: number): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value).slice(0, max);
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function looseUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const value = raw.trim();
  if (!value) return "";
  if (/^(none|n\/a)$/i.test(value)) return value.toLowerCase() === "n/a" ? "n/a" : "none";
  return exactHttpUrl(value) ?? "";
}

function normalizeLabeledRows(value: unknown, columns: SampleColumn[], snapshotDate: string): StoredRow[] {
  if (!Array.isArray(value)) throw new HttpError(400, "rows has to be an array.");
  const sourceColumn = columns.find((column) => column.label.toLowerCase() === "source url" || column.key === "source_url");
  if (!sourceColumn) throw new HttpError(400, "Include a Source URL column.");
  const fetchedColumn = columns.find((column) => column.label.toLowerCase() === "fetched date" || column.key === "fetched_date");
  const titleColumn = columns.find((column) => column.label.toLowerCase() === "title");
  const nameColumn = columns.find((column) => column.label.toLowerCase() === "source") ?? columns[0];
  return value.map((item, index) => {
    const row = asObject(item);
    if (!row) throw new HttpError(400, `Row ${index + 1} has to be an object.`);
    const cells: Record<string, string> = {};
    for (const column of columns) {
      const raw = row[column.label] ?? row[column.key];
      if (column.kind === "url") {
        const url = looseUrl(raw);
        if (typeof raw === "string" && raw.trim() && !url) {
          throw new HttpError(400, `Row ${index + 1} has a ${column.label} that is not an http(s) URL.`);
        }
        cells[column.key] = url;
      } else if (column.kind === "mono") {
        cells[column.key] = cellString(raw, 200);
      } else if (column.kind === "date") {
        cells[column.key] = cellString(raw, 80);
      } else {
        cells[column.key] = cellString(raw, 2000);
      }
    }
    const sourceUrl = exactHttpUrl(cells[sourceColumn.key] ?? "");
    if (!sourceUrl) throw new HttpError(400, `Row ${index + 1} needs an http(s) source URL.`);
    cells[sourceColumn.key] = sourceUrl;
    const fetchedRaw = fetchedColumn ? cells[fetchedColumn.key] : snapshotDate;
    if (fetchedRaw && !DATE_RE.test(fetchedRaw)) {
      throw new HttpError(400, `Row ${index + 1} needs a YYYY-MM-DD fetched date.`);
    }
    const fetchedDate = fetchedRaw || snapshotDate;
    if (fetchedColumn) cells[fetchedColumn.key] = fetchedDate;
    const company = (cells[nameColumn.key] || "Row").slice(0, 500);
    const plan = ((titleColumn ? cells[titleColumn.key] : "") || company).slice(0, 500);
    return {
      company,
      plan,
      price: "",
      billing: "",
      altPrice: "",
      allowance: "",
      seats: "",
      highlights: "",
      sourceUrl,
      fetchedDate,
      cells,
    };
  });
}

function normalizeRows(value: unknown, snapshotDate: string): StoredRow[] {
  if (!Array.isArray(value)) throw new HttpError(400, "rows has to be an array.");
  return value.map((item, index) => {
    const row = asObject(item);
    if (!row) throw new HttpError(400, `Row ${index + 1} has to be an object.`);
    const company = text(row.company, 120);
    const plan = text(row.plan ?? row.planName ?? row.plan_name, 120);
    const sourceUrl = exactHttpUrl(text(row.sourceUrl ?? row.source_url, 2000));
    const fetchedDate = text(row.fetchedDate ?? row.fetched_date, 20) || snapshotDate;
    if (!company || !plan) throw new HttpError(400, `Row ${index + 1} needs a company and a plan.`);
    if (!sourceUrl) throw new HttpError(400, `Row ${index + 1} needs an http(s) source URL.`);
    if (!DATE_RE.test(fetchedDate)) throw new HttpError(400, `Row ${index + 1} needs a YYYY-MM-DD fetched date.`);
    const highlightSource = row.highlights ?? row.features;
    const highlights = Array.isArray(highlightSource)
      ? highlightSource.map((part) => text(part, 300)).filter(Boolean).join(" · ").slice(0, 1000)
      : text(highlightSource, 1000);
    const stored = {
      company,
      plan,
      price: text(row.price, 80),
      billing: text(row.billing, 180),
      altPrice: text(row.altPrice ?? row.alt_price ?? row.otherPrice ?? row.other_price, 180),
      allowance: text(row.allowance, 240),
      seats: text(row.seats, 120),
      highlights,
      sourceUrl,
      fetchedDate,
    };
    return { ...stored, cells: null };
  });
}

function normalizeKpis(value: unknown, rows: StoredRow[], snapshotDate: string, columns: SampleColumn[] | null, filterKey: string): Kpi[] {
  if (!Array.isArray(value) || value.length === 0) {
    if (columns) {
      const filter = columns.find((column) => column.key === filterKey);
      const distinct = new Set(rows.map((row) => row.cells?.[filterKey] || "").filter(Boolean));
      return [
        { label: filter?.label ?? "Groups", value: String(distinct.size) },
        { label: "Rows", value: String(rows.length) },
        { label: "Snapshot", value: snapshotDate },
      ];
    }
    const companies = new Set(rows.map((row) => row.company));
    return [
      { label: "Companies", value: String(companies.size) },
      { label: "Plans compared", value: String(rows.length) },
      { label: "Snapshot", value: snapshotDate },
    ];
  }
  const kpis: Kpi[] = [];
  for (const item of value.slice(0, 6)) {
    const kpi = asObject(item);
    if (!kpi) continue;
    const label = text(kpi.label, 60);
    const amount = text(kpi.value, 40);
    if (label && amount) kpis.push({ label, value: amount });
  }
  if (kpis.length === 0) throw new HttpError(400, "Each KPI needs a label and a value.");
  return kpis;
}

async function writeRows(q: Query, slug: string, rows: StoredRow[]) {
  const params: unknown[] = [];
  const values: string[] = [];
  rows.forEach((row, index) => {
    const base = params.length;
    params.push(
      slug,
      index,
      row.company,
      row.plan,
      row.price,
      row.billing,
      row.altPrice,
      row.allowance,
      row.seats,
      row.highlights,
      row.sourceUrl,
      row.fetchedDate,
      row.cells ? JSON.stringify(row.cells) : null,
    );
    const placeholders = Array.from({ length: 13 }, (_, i) => `$${base + i + 1}`);
    placeholders[12] = `${placeholders[12]}::jsonb`;
    values.push(`(${placeholders.join(",")})`);
  });
  await q(
    `insert into sample_rows
      (slug, position, company, plan_name, price, billing, alt_price, allowance, seats, highlights, source_url, fetched_date, cells)
     values ${values.join(",")}`,
    params,
  );
}

export async function publishSample(input: unknown): Promise<{ slug: string; path: string; created: boolean }> {
  const body = asObject(input);
  if (!body) throw new HttpError(400, "Expected a JSON object.");
  const slug = text(body.slug, 48).toLowerCase();
  if (!SLUG_RE.test(slug) || slug.length < 2) {
    throw new HttpError(400, "Slug must be 2–48 characters: lowercase letters, numbers, and hyphens.");
  }
  const company = text(body.company, 120);
  const title = text(body.title, 180);
  if (!company || !title) throw new HttpError(400, "Company and title are required.");
  const ogTitle =
    text(body.ogTitle ?? body.og_title, 180) || (title.includes("Firecrawl") ? title : `${title} | Firecrawl`);
  const description =
    text(body.description, 400) ||
    `Prepared for ${company}. Enter your work email to open this Firecrawl sample.`;
  const summary = text(body.summary, 2000, true);
  const snapshotDate = text(body.snapshotDate ?? body.snapshot_date, 20);
  if (!DATE_RE.test(snapshotDate) || Number.isNaN(Date.parse(`${snapshotDate}T00:00:00Z`))) {
    throw new HttpError(400, "snapshotDate must be YYYY-MM-DD.");
  }
  const allowedDomains = normalizeDomains(body.allowedDomains ?? body.allowed_domains);
  if (allowedDomains.length === 0) throw new HttpError(400, "Add at least one allowed domain.");
  const columns = body.columns == null ? null : normalizeColumns(body.columns);
  const filterKey = columns ? resolveFilter(body.filterColumn ?? body.filter_column, columns) : "";
  const rows = columns ? normalizeLabeledRows(body.rows, columns, snapshotDate) : normalizeRows(body.rows, snapshotDate);
  if (rows.length === 0) throw new HttpError(400, "Add at least one row.");
  if (rows.length > 500) throw new HttpError(400, "A sample can hold up to 500 rows.");
  const kpis = normalizeKpis(body.kpis, rows, snapshotDate, columns, filterKey);
  const domains = JSON.stringify(allowedDomains);
  const kpiJson = JSON.stringify(kpis);
  const columnsJson = columns ? JSON.stringify(columns) : null;

  const created = await withTransaction(async (q) => {
    const existing = await q<{ slug: string }>("select slug from samples where slug = $1", [slug]);
    if (existing.length) {
      await q(
        `update samples
         set company = $2, title = $3, og_title = $4, description = $5, summary = $6,
             snapshot_date = $7, allowed_domains = $8::jsonb, kpis = $9::jsonb,
             columns = $10::jsonb, filter_column = $11, updated_at = now()
         where slug = $1`,
        [slug, company, title, ogTitle, description, summary, snapshotDate, domains, kpiJson, columnsJson, filterKey],
      );
      await q("delete from sample_rows where slug = $1", [slug]);
    } else {
      await q(
        `insert into samples
          (slug, company, title, og_title, description, summary, snapshot_date, allowed_domains, kpis, columns, filter_column)
         values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11)`,
        [slug, company, title, ogTitle, description, summary, snapshotDate, domains, kpiJson, columnsJson, filterKey],
      );
    }
    await writeRows(q, slug, rows);
    return existing.length === 0;
  });

  return { slug, path: `/for/${slug}`, created };
}
