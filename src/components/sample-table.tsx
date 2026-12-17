"use client";

import { useMemo, useState } from "react";
import type { SampleColumn, SampleRow } from "@/lib/types";

function money(value: string): number | null {
  if (!/[$]|USD/i.test(value)) return null;
  const match = value.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function plainNumber(value: string): number | null {
  const cleaned = value.replace(/,/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function hostPath(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
    return `${parsed.host}${path}`;
  } catch {
    return url;
  }
}

function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function mentions(value: string, company: string): boolean {
  const needle = company.trim().toLowerCase();
  if (!needle) return false;
  const hay = value.toLowerCase();
  let from = 0;
  while (from < hay.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) return false;
    const before = at === 0 || !/[a-z0-9]/i.test(hay[at - 1]);
    const afterAt = at + needle.length;
    const after = afterAt >= hay.length || !/[a-z0-9]/i.test(hay[afterAt]);
    if (before && after) return true;
    from = at + 1;
  }
  return false;
}

export function SampleTable({
  columns,
  rows,
  filterKey,
  subject,
  slug,
  snapshotDate,
}: {
  columns: SampleColumn[];
  rows: SampleRow[];
  filterKey: string;
  subject: string;
  slug: string;
  snapshotDate: string;
}) {
  const [query, setQuery] = useState("");
  const [facet, setFacet] = useState("all");
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const pricing = columns.some((column) => column.key === "plan");
  const filterColumn = columns.find((column) => column.key === filterKey) ?? columns[0];

  const options = useMemo(() => {
    const seen: string[] = [];
    for (const row of rows) {
      const value = row.cells[filterColumn?.key ?? ""] ?? "";
      if (value && !seen.includes(value)) seen.push(value);
    }
    return seen;
  }, [rows, filterColumn]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let next = rows.filter((row) => {
      if (facet !== "all" && (row.cells[filterColumn?.key ?? ""] ?? "") !== facet) return false;
      if (!needle) return true;
      return Object.values(row.cells).join("\n").toLowerCase().includes(needle);
    });
    if (sort) {
      const column = columns.find((item) => item.key === sort.key);
      const dir = sort.dir === "asc" ? 1 : -1;
      next = [...next].sort((a, b) => {
        const left = a.cells[sort.key] ?? "";
        const right = b.cells[sort.key] ?? "";
        if (column?.kind === "mono") {
          const leftNumber = money(left) ?? plainNumber(left);
          const rightNumber = money(right) ?? plainNumber(right);
          if (leftNumber == null && rightNumber == null) return left.localeCompare(right, undefined, { numeric: true });
          if (leftNumber == null) return 1;
          if (rightNumber == null) return -1;
          return (leftNumber - rightNumber) * dir;
        }
        return left.localeCompare(right, undefined, { numeric: true }) * dir;
      });
    }
    return next;
  }, [rows, query, facet, sort, columns, filterColumn]);

  function toggle(key: string) {
    setSort((current) => {
      if (!current || current.key !== key) return { key, dir: "asc" };
      if (current.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  }

  function exportCsv() {
    const lines = [
      columns.map((column) => column.label),
      ...visible.map((row) => columns.map((column) => row.cells[column.key] ?? "")),
    ];
    const csv = `\uFEFF${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug}-${snapshotDate || "export"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const filterLabel = filterColumn?.label.toLowerCase() ?? "value";
  const allLabel =
    filterKey === "company" || filterLabel === "company"
      ? "All companies"
      : filterLabel === "category"
        ? "All categories"
        : filterLabel.endsWith("s")
          ? `All ${filterLabel}`
          : `All ${filterLabel}s`;

  return (
    <div className="table-block">
      <div className="toolbar">
        <input
          className="search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={pricing ? "Search plans, prices, features" : "Search rows"}
          aria-label={pricing ? "Search plans" : "Search rows"}
        />
        <select
          value={facet}
          onChange={(event) => setFacet(event.target.value)}
          aria-label={filterKey === "company" ? "Filter by company" : `Filter by ${filterLabel}`}
        >
          <option value="all">{allLabel}</option>
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <p className="count">
          {visible.length} of {rows.length}
        </p>
        <button type="button" className="export" onClick={exportCsv}>
          Export CSV
        </button>
      </div>
      <div className="table-scroll">
        <table className="data" style={{ minWidth: Math.max(920, columns.length * 148) }}>
          <caption className="sr">{pricing ? "Pricing and packaging rows" : "Sample rows"}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sort?.key === column.key;
                return (
                  <th key={column.key} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                    <button type="button" className="sort" onClick={() => toggle(column.key)}>
                      {column.label}
                      {active ? <span>{sort.dir === "asc" ? "↑" : "↓"}</span> : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td className="empty" colSpan={columns.length}>
                  {pricing ? "No plans match that search." : "No rows match that search."}
                </td>
              </tr>
            ) : (
              visible.map((row, index) => {
                const subjectRow = Object.values(row.cells).some((value) => mentions(value, subject));
                return (
                  <tr key={`${row.cells[columns[0]?.key ?? ""] ?? "row"}-${index}`} className={subjectRow ? "is-subject" : undefined}>
                    {columns.map((column, columnIndex) => {
                      const value = row.cells[column.key] ?? "";
                      const href = column.kind === "url" ? safeHref(value) : null;
                      return (
                        <td
                          key={column.key}
                          className={[columnIndex === 0 ? "strong" : "", column.kind === "mono" || column.kind === "date" ? "num" : "", column.kind === "text" ? "clip" : ""]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {href ? (
                            <a className="source" href={href} target="_blank" rel="noreferrer" title={href}>
                              {hostPath(href)}
                            </a>
                          ) : (
                            value || "—"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
