/**
 * At most 30 reviews an hour for each visitor. The count is kept by the shared limiter: in Redis when it is set up,
 * so every server agrees, and in memory otherwise (a restart clears it). A Redis failure never stops a review.
 */
import { hit } from "../accounts/limiter";

const LIMIT = { max: 30, windowSeconds: 3_600 };

/** `now` is only for tests. */
export async function allowReview(visitor: string, now: number = Date.now()): Promise<boolean> {
  return (await hit(`review:${visitor}`, LIMIT, now)).allowed;
}
