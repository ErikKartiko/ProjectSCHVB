// Rate limiter in-memory per instance. Untuk produksi multi-instance di Vercel,
// ganti dengan Upstash Redis / Vercel Firewall (lihat README).
type Bucket = { count: number; resetAt: number };
const g = globalThis as typeof globalThis & { __psRateBuckets?: Map<string, Bucket> };
const buckets = g.__psRateBuckets ?? new Map<string, Bucket>();
g.__psRateBuckets = buckets;

/** true = diizinkan, false = terkena limit */
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (b.count >= max) return false;
  b.count++;
  return true;
}

export function clientIpFrom(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}