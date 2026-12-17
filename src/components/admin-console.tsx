"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { OpenEvent, SampleSummary } from "@/lib/types";

const rowExample = `[
  {
    "company": "Acme",
    "plan": "Pro",
    "price": "$20",
    "billing": "per month",
    "altPrice": "",
    "allowance": "100 credits",
    "seats": "1",
    "highlights": "Feature one · Feature two",
    "sourceUrl": "https://example.com/pricing",
    "fetchedDate": "2026-12-17"
  }
]`;

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export function AdminConsole({
  authed,
  samples,
  opens,
}: {
  authed: boolean;
  samples: SampleSummary[];
  opens: OpenEvent[];
}) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [mode, setMode] = useState<"form" | "json">("form");
  const [notice, setNotice] = useState<string | null>(null);
  const [slug, setSlug] = useState("");
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [snapshotDate, setSnapshotDate] = useState("2026-12-17");
  const [domains, setDomains] = useState("");
  const [rowsText, setRowsText] = useState("");
  const [jsonText, setJsonText] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "That key doesn’t match.");
        setPending(false);
        return;
      }
      setKey("");
      router.refresh();
    } catch {
      setError("Couldn’t reach the server.");
      setPending(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST", headers: { accept: "application/json" } });
    router.refresh();
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    let body: unknown;
    try {
      if (mode === "json") {
        body = JSON.parse(jsonText);
      } else {
        const rows = JSON.parse(rowsText || "[]") as unknown;
        body = {
          slug,
          company,
          title,
          summary,
          snapshotDate,
          allowedDomains: domains.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean),
          rows,
        };
      }
    } catch {
      setError("That JSON didn’t parse.");
      setPending(false);
      return;
    }
    try {
      const res = await fetch("/api/samples", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; path?: string; created?: boolean };
      if (!res.ok || !data.path) {
        setError(data.error || "Couldn’t publish that sample.");
        setPending(false);
        return;
      }
      setNotice(`${data.created ? "Published" : "Updated"} ${origin}${data.path}`);
      setPending(false);
      router.refresh();
    } catch {
      setError("Couldn’t reach the server.");
      setPending(false);
    }
  }

  async function copy(path: string) {
    const url = `${origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Copied ${url}`);
    } catch {
      setNotice(url);
    }
  }

  if (!authed) {
    return (
      <section className="gate admin-gate">
        <p className="badge">
          <span className="badge-dot" />
          Reps
        </p>
        <h1>Enter the admin key</h1>
        <p className="gate-copy">Publishing and the open log stay behind the key from your Secrets card.</p>
        <form className="gate-form" onSubmit={unlock}>
          <label htmlFor="admin-key">Admin key</label>
          <div className="gate-row">
            <input
              id="admin-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(event) => setKey(event.target.value)}
              required
            />
            <button type="submit" disabled={pending}>
              {pending ? "Checking" : "Continue"}
            </button>
          </div>
          {error ? (
            <p className="gate-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="fine">The key is checked on the server and kept in an HttpOnly session.</p>
          )}
        </form>
      </section>
    );
  }

  const curl = `curl -X POST ${origin || "https://your-app"}/api/samples \\
  -H "Authorization: Bearer $ADMIN_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d @sample.json`;

  return (
    <div className="admin">
      <div className="admin-top">
        <div>
          <p className="kicker">Opens & views</p>
          <h1>Published samples</h1>
        </div>
        <button type="button" className="text-button" onClick={logout}>
          Lock admin
        </button>
      </div>

      <div className="sample-list">
        {samples.length === 0 ? <p className="fine">No samples yet.</p> : null}
        {samples.map((sample) => (
          <article key={sample.slug} className="sample-card">
            <div>
              <p className="strong">{sample.company}</p>
              <p className="muted">{sample.title}</p>
              <p className="meta">
                /for/{sample.slug} · {sample.rowCount} rows · {sample.unlocks}{" "}
                {sample.unlocks === 1 ? "unlock" : "unlocks"}
              </p>
            </div>
            <div className="card-actions">
              <a href={`/for/${sample.slug}`}>Open</a>
              <button type="button" onClick={() => copy(`/for/${sample.slug}`)}>
                Copy link
              </button>
            </div>
          </article>
        ))}
      </div>

      <section className="panel">
        <h2>Open log</h2>
        {opens.length === 0 ? (
          <p className="fine">No opens yet.</p>
        ) : (
          <div className="table-scroll short">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Sample</th>
                  <th>Email</th>
                  <th>Event</th>
                  <th>Referrer</th>
                </tr>
              </thead>
              <tbody>
                {opens.map((open) => (
                  <tr key={open.id} title={open.userAgent}>
                    <td className="num">{formatWhen(open.unlockedAt)}</td>
                    <td>{open.slug}</td>
                    <td>{open.email}</td>
                    <td>{open.eventType}</td>
                    <td className="muted">{open.referrer || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="admin-top">
          <h2>Publish a sample</h2>
          <div className="tabs">
            <button type="button" className={mode === "form" ? "on" : ""} onClick={() => setMode("form")}>
              Form
            </button>
            <button type="button" className={mode === "json" ? "on" : ""} onClick={() => setMode("json")}>
              JSON
            </button>
          </div>
        </div>
        <form onSubmit={publish} className="publisher">
          {mode === "form" ? (
            <>
              <div className="form-grid">
                <label>
                  Slug
                  <input value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="acme" required />
                </label>
                <label>
                  Company
                  <input value={company} onChange={(event) => setCompany(event.target.value)} required />
                </label>
                <label>
                  Title
                  <input value={title} onChange={(event) => setTitle(event.target.value)} required />
                </label>
                <label>
                  Snapshot
                  <input value={snapshotDate} onChange={(event) => setSnapshotDate(event.target.value)} required />
                </label>
              </div>
              <label>
                Allowed domains
                <input
                  value={domains}
                  onChange={(event) => setDomains(event.target.value)}
                  placeholder="acme.com"
                  required
                />
              </label>
              <label>
                Summary
                <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} />
              </label>
              <label>
                Rows JSON
                <textarea
                  value={rowsText}
                  onChange={(event) => setRowsText(event.target.value)}
                  rows={10}
                  placeholder={rowExample}
                  required
                  spellCheck={false}
                />
              </label>
            </>
          ) : (
            <label>
              Sample JSON
              <textarea
                value={jsonText}
                onChange={(event) => setJsonText(event.target.value)}
                rows={16}
                spellCheck={false}
                required
                placeholder='{"slug":"acme","company":"Acme","title":"Acme pricing","snapshotDate":"2026-12-17","allowedDomains":["acme.com"],"rows":[]}'
              />
            </label>
          )}
          <div className="publish-row">
            <button type="submit" disabled={pending}>
              {pending ? "Publishing" : "Publish"}
            </button>
            {error ? <p className="gate-error">{error}</p> : null}
            {notice ? <p className="notice">{notice}</p> : null}
          </div>
        </form>
        <pre className="curl">{curl}</pre>
        <p className="fine">
          A successful publish returns <span className="num">path</span>, the live <span className="num">/for/&lt;slug&gt;</span> route.
          Sending the same slug again replaces that sample. Domains in INTERNAL_EMAIL_DOMAINS can always open a page.
        </p>
      </section>
    </div>
  );
}
