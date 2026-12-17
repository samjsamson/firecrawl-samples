import "server-only";

export async function notifySlack(text: string): Promise<void> {
  const raw = process.env.SLACK_OPEN_WEBHOOK_URL?.trim() ?? "";
  if (!raw) return;
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return;
  }
  if (target.protocol !== "https:") return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 500) }),
      signal: controller.signal,
    });
  } catch {
    console.error("slack notify failed");
  } finally {
    clearTimeout(timer);
  }
}
