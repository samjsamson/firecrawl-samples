export function createdByName(createdBy: unknown, createdByAlias: unknown): string {
  const raw = typeof createdBy === "string" ? createdBy : typeof createdByAlias === "string" ? createdByAlias : "";
  const cleaned = raw.replace(/[\x00-\u001f\u007f]+/g, " ").trim().slice(0, 120);
  return cleaned || "Someone";
}

export function sampleCreatedText(createdBy: string, origin: string, path: string): string {
  const base = origin.replace(/\/$/, "");
  return `${createdBy} created ${base}${path}`;
}
