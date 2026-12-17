type Bucket = { reset: number; count: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) buckets.clear();
  const current = buckets.get(key);
  if (!current || current.reset < now) {
    buckets.set(key, { reset: now + windowMs, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}
