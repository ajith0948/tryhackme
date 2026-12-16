/**
 * The one Upstash Redis client, shared by the limiter, the health check and the sample cache.
 *
 * `withRedis(work)` never throws. It answers undefined when Redis is off, resting after a failure, too slow, or the
 * work failed. After a failure Redis is left alone for a while and callers use their own fallback (memory).
 */
import { Redis } from "@upstash/redis";
import { redisKeys } from "@/accounts/config";

const REDIS_TIMEOUT_MS = 1_000;
/** After a Redis failure, use memory for a short while instead of waiting a second on every request. */
const REDIS_PAUSE_MS = 30_000;

let client: { redis: Redis; id: string } | null = null;
let pausedUntil = 0;

function redis(): Redis | null {
  const keys = redisKeys();
  if (!keys) return null;
  const id = `${keys.url}|${keys.token}`;
  if (client?.id !== id) {
    client = {
      id,
      // No retries and a 1 second limit on each call: the memory fallback is always there.
      redis: new Redis({
        url: keys.url,
        token: keys.token,
        retry: false,
        automaticDeserialization: false,
        signal: () => AbortSignal.timeout(REDIS_TIMEOUT_MS),
      }),
    };
  }
  return client.redis;
}

/** Runs `work` with Redis. undefined = off, resting, too slow or failed. A missing key is null, not undefined. */
export async function withRedis<T>(work: (redis: Redis) => Promise<T>): Promise<T | undefined> {
  const redisClient = redis();
  if (!redisClient || Date.now() < pausedUntil) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("redis timeout")), REDIS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work(redisClient), timeout]);
  } catch {
    pausedUntil = Date.now() + REDIS_PAUSE_MS;
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** For tests: forget the client and the pause. */
export function resetRedis(): void {
  client = null;
  pausedUntil = 0;
}
