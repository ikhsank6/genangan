/** Batas laju jendela geser sederhana di memori. */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    const ok = list.length < max;
    if (ok) list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) this.sweep(now);
    return ok;
  }

  private sweep(now: number): void {
    for (const [k, list] of this.hits) if (list.every((t) => now - t > 600_000)) this.hits.delete(k);
    while (this.hits.size > 20_000) this.hits.delete(this.hits.keys().next().value as string);
  }
}
