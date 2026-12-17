import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

let logoPromise: Promise<string | null> | null = null;

function logoSrc(): Promise<string | null> {
  logoPromise ??= readFile(join(process.cwd(), "public/brand/wordmark.svg"))
    .then((buf) => `data:image/svg+xml;base64,${buf.toString("base64")}`)
    .catch(() => null);
  return logoPromise;
}

function snapshotLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export async function renderSampleCard(input: { company: string; title: string; snapshotDate: string }) {
  const logo = await logoSrc();
  const company = input.company.slice(0, 32);
  const titleSize = company.length > 16 ? 56 : 76;
  const stripped = input.title.replace(new RegExp(`^${input.company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['’]s\\s+`, "i"), "");
  const pills = [snapshotLabel(input.snapshotDate), "Work email required", "Built with Firecrawl"];
  return (
    <div
      style={{
        width: "1200px",
        height: "630px",
        display: "flex",
        background: "#FAFAFA",
        padding: "46px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          background: "#FFFFFF",
          border: "1px solid #E7E5E4",
          borderRadius: "28px",
          padding: "48px 52px",
        }}
      >
        {logo ? (
          <img src={logo} height={40} width={172} style={{ objectFit: "contain", objectPosition: "left center" }} />
        ) : (
          <div style={{ display: "flex", fontSize: 28, color: "#FF4C00", fontWeight: 700 }}>Firecrawl</div>
        )}
        <div
          style={{
            display: "flex",
            marginTop: "54px",
            fontSize: 18,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "#FF4C00",
            fontWeight: 600,
          }}
        >
          Prepared for
        </div>
        <div
          style={{
            display: "flex",
            marginTop: "10px",
            fontSize: titleSize,
            lineHeight: 1.02,
            color: "#111111",
            fontWeight: 650,
          }}
        >
          {company}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: "16px",
            fontSize: 30,
            lineHeight: 1.25,
            color: "#3F3F3F",
            maxWidth: "920px",
          }}
        >
          {stripped || input.title}
        </div>
        <div style={{ display: "flex", marginTop: "auto", gap: "12px" }}>
          {pills.map((pill) => (
            <div
              key={pill}
              style={{
                display: "flex",
                alignItems: "center",
                border: "1px solid #E7E5E4",
                borderRadius: "999px",
                padding: "10px 16px",
                fontSize: 20,
                color: "#111111",
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export async function renderHomeCard() {
  const logo = await logoSrc();
  return (
    <div
      style={{
        width: "1200px",
        height: "630px",
        display: "flex",
        background: "#FAFAFA",
        padding: "46px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          background: "#FFFFFF",
          border: "1px solid #E7E5E4",
          borderRadius: "28px",
          padding: "48px 52px",
        }}
      >
        {logo ? (
          <img src={logo} height={40} width={172} style={{ objectFit: "contain", objectPosition: "left center" }} />
        ) : (
          <div style={{ display: "flex", fontSize: 28, color: "#FF4C00", fontWeight: 700 }}>Firecrawl</div>
        )}
        <div
          style={{
            display: "flex",
            marginTop: "72px",
            fontSize: 22,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "#FF4C00",
            fontWeight: 600,
          }}
        >
          Firecrawl Samples
        </div>
        <div style={{ display: "flex", marginTop: "16px", fontSize: 68, lineHeight: 1.02, color: "#111111", fontWeight: 650 }}>
          A private page for one account.
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 28, color: "#3F3F3F" }}>
          Work email to open. Branded when you share the link.
        </div>
      </div>
    </div>
  );
}
