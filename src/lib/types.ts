export type Kpi = { label: string; value: string };

export type ColumnKind = "text" | "url" | "mono" | "date";

export type SampleColumn = {
  key: string;
  label: string;
  kind: ColumnKind;
};

export type SampleRow = {
  cells: Record<string, string>;
};

export type SampleMeta = {
  slug: string;
  company: string;
  title: string;
  ogTitle: string;
  description: string;
  summary: string;
  snapshotDate: string;
  allowedDomains: string[];
  kpis: Kpi[];
  columns: SampleColumn[];
  filterKey: string;
};

export type Sample = SampleMeta & { rows: SampleRow[] };

export type SampleSummary = {
  slug: string;
  company: string;
  title: string;
  snapshotDate: string;
  rowCount: number;
  unlocks: number;
  createdAt: string;
};

export type OpenEvent = {
  id: string;
  slug: string;
  email: string;
  unlockedAt: string;
  userAgent: string;
  referrer: string;
  eventType: string;
};
