export class RateLimiter {
  private entries = new Map<string, { until: number; count: number }>();
  allow(key: string, max: number, windowMs: number, now = Date.now()) {
    const e = this.entries.get(key);
    if (!e || now >= e.until) { this.entries.set(key, { until: now + windowMs, count: 1 }); return true; }
    if (e.count >= max) return false;
    e.count++; return true;
  }
  prune(now = Date.now()) { for (const [key, e] of this.entries) if (now >= e.until) this.entries.delete(key); }
}
