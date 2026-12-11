/** At most 30 reviews an hour for each visitor. Kept in memory, so a restart clears it. */
const LIMIT = 30;
const HOUR_MS = 3_600_000;
const MAX_VISITORS = 5_000;

const reviews = new Map<string, number[]>();

export function allowReview(visitor: string, now: number = Date.now()): boolean {
  if (reviews.size > MAX_VISITORS) reviews.clear();
  const recent = (reviews.get(visitor) ?? []).filter((time) => now - time < HOUR_MS);
  const allowed = recent.length < LIMIT;
  if (allowed) recent.push(now);
  reviews.set(visitor, recent);
  return allowed;
}
