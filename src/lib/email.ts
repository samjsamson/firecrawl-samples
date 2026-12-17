const FREE_DOMAINS = [
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.co.in",
  "yahoo.fr",
  "yahoo.de",
  "yahoo.ca",
  "yahoo.com.au",
  "ymail.com",
  "rocketmail.com",
  "hotmail.com",
  "hotmail.co.uk",
  "outlook.com",
  "outlook.co.uk",
  "live.com",
  "live.co.uk",
  "msn.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "protonmail.ch",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "gmx.de",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "yandex.ru",
  "fastmail.com",
  "fastmail.fm",
  "tutanota.com",
  "tuta.com",
  "tutamail.com",
  "hey.com",
  "inbox.com",
  "qq.com",
  "163.com",
  "126.com",
  "rediffmail.com",
  "mail.ru",
  "comcast.net",
  "verizon.net",
  "att.net",
  "sbcglobal.net",
  "cox.net",
];

// Your own team's domains: always allowed through every gate and never counted as prospect opens.
export const INTERNAL_DOMAINS = (process.env.INTERNAL_EMAIL_DOMAINS ?? "")
  .split(",")
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export type GateCode = "invalid" | "free" | "domain" | "rate";

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > 254) return null;
  if (email.includes("..")) return null;
  if (!EMAIL_RE.test(email)) return null;
  return email;
}

export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

export function domainMatches(domain: string, allowed: string): boolean {
  const expected = allowed.trim().toLowerCase().replace(/^@/, "").replace(/\.$/, "");
  if (!expected || expected.includes("/") || expected.includes(" ")) return false;
  return domain === expected || domain.endsWith(`.${expected}`);
}

export function isFreeWebmail(email: string): boolean {
  const domain = emailDomain(email);
  return FREE_DOMAINS.some((free) => domainMatches(domain, free));
}

export function isProspect(email: string): boolean {
  const domain = emailDomain(email);
  return !INTERNAL_DOMAINS.some((internal) => domainMatches(domain, internal));
}

export function gateMessage(code: string, company: string): string | null {
  if (code === "invalid") return "Enter a valid email address.";
  if (code === "free") {
    return "Use your work email. Personal inboxes such as Gmail, Outlook, and iCloud aren’t accepted.";
  }
  if (code === "domain") {
    return `That domain isn’t approved for this sample. Use your work email at ${company}.`;
  }
  if (code === "rate") return "Too many attempts. Wait a few minutes and try again.";
  return null;
}

export function checkWorkEmail(
  raw: string,
  allowedDomains: string[],
  company: string,
): { ok: true; email: string } | { ok: false; code: GateCode; error: string } {
  const email = normalizeEmail(raw);
  if (!email) {
    return { ok: false, code: "invalid", error: gateMessage("invalid", company) ?? "Enter a valid email address." };
  }
  if (isFreeWebmail(email)) {
    return { ok: false, code: "free", error: gateMessage("free", company) ?? "Use your work email." };
  }
  const domain = emailDomain(email);
  const allowed = [...allowedDomains, ...INTERNAL_DOMAINS];
  if (!allowed.some((item) => domainMatches(domain, item))) {
    return {
      ok: false,
      code: "domain",
      error: gateMessage("domain", company) ?? "That domain isn’t approved for this sample.",
    };
  }
  return { ok: true, email };
}
