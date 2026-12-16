/**
 * One rate limiter for the whole app: `hit(key, { max, windowSeconds })`.
 *
 * With Upstash Redis the counts are shared by every server. Without it, or when Redis fails or is slow, the counts
 * live in this process's memory. A Redis problem never stops a login or a review.
 *
 * The key is turned into an HMAC before it is stored, in Redis and in memory, so no email, address or user id is
 * ever kept as it is.
 */
import { createHmac, randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { authSecret, redisKeys } from "@/accounts/config";

export interface Limit {
  max: number;
  windowSeconds: number;
}

export interface HitResult {
  allowed: boolean;
  /** Seconds until a new try is allowed. 0 when allowed. */
  retryAfter: number;
}

const REDIS_TIMEOUT_MS = 1_000;
/** After a Redis failure, use memory for a short while instead of waiting a second on every request. */
const REDIS_PAUSE_MS = 30_000;
const MAX_ENTRIES = 10_000;
const KEEP_AFTER_SWEEP = 9_000;
const SWEEP_EVERY_MS = 60_000;

/** Counts a hit in one step: INCR, and the window starts at the first hit. Returns { count, milliseconds left }. */
const SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local left = redis.call('PTTL', KEYS[1])
if count == 1 or left < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  left = tonumber(ARGV[1])
end
return { count, left }
`;

// Used when there is no BETTER_AUTH_SECRET (guest-only site): a key that dies with the process.
let processKey: Buffer | null = null;

/** The same input always gives the same output while the secret stays the same. */
function digest(key: string): string {
  const secret = authSecret();
  processKey ??= randomBytes(32);
  return createHmac("sha256", secret ?? processKey).update(key).digest("base64url");
}

// ---- memory ----

interface Entry {
  count: number;
  resetAt: number;
}

const memory = new Map<string, Entry>();
let lastSweep = 0;

function sweep(now: number): void {
  lastSweep = now;
  for (const [key, entry] of memory) if (entry.resetAt <= now) memory.delete(key);
  // Still too many live keys: forget the oldest ones, so memory cannot grow without end.
  for (const key of memory.keys()) {
    if (memory.size <= KEEP_AFTER_SWEEP) break;
    memory.delete(key);
  }
}

function hitMemory(key: string, rule: Limit, now: number): HitResult {
  if (memory.size >= MAX_ENTRIES || now - lastSweep >= SWEEP_EVERY_MS) sweep(now);
  let entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + rule.windowSeconds * 1_000 };
    memory.delete(key);
    memory.set(key, entry);
  }
  entry.count += 1;
  const allowed = entry.count <= rule.max;
  return { allowed, retryAfter: allowed ? 0 : Math.max(1, Math.ceil((entry.resetAt - now) / 1_000)) };
}

// ---- Redis ----

let client: { redis: Redis; id: string } | null = null;
let pausedUntil = 0;

function redis(): Redis | null {
  const keys = redisKeys();
  if (!keys) return null;
  const id = `${keys.url}|${keys.token}`;
  if (client?.id !== id) {
    client = {
      id,
      // No retries and a 1 second limit on each call: the memory limiter is the fallback.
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

async function hitRedis(redisClient: Redis, key: string, rule: Limit): Promise<HitResult> {
  const windowMs = rule.windowSeconds * 1_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("redis timeout")), REDIS_TIMEOUT_MS);
  });
  try {
    const reply = await Promise.race([
      redisClient.eval<[string], [number, number]>(SCRIPT, [key], [String(windowMs)]),
      timeout,
    ]);
    if (!Array.isArray(reply)) throw new Error("redis reply");
    const count = Number(reply[0]);
    const left = Number(reply[1]);
    if (!Number.isFinite(count) || !Number.isFinite(left)) throw new Error("redis reply");
    const allowed = count <= rule.max;
    return { allowed, retryAfter: allowed ? 0 : Math.max(1, Math.ceil(left / 1_000)) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Counts one try for `key`. `now` is only for tests: it moves the clock of the memory limiter.
 * Never throws.
 */
export async function hit(key: string, rule: Limit, now: number = Date.now()): Promise<HitResult> {
  const safeKey = `rl:${digest(key)}`;
  const redisClient = redis();
  if (redisClient && Date.now() >= pausedUntil) {
    try {
      return await hitRedis(redisClient, safeKey, rule);
    } catch {
      pausedUntil = Date.now() + REDIS_PAUSE_MS;
    }
  }
  return hitMemory(safeKey, rule, now);
}

/** For tests: forget every count and every Redis pause. */
export function resetLimiter(): void {
  memory.clear();
  lastSweep = 0;
  pausedUntil = 0;
  client = null;
}

/** For tests: how many keys memory holds, and what they are. */
export const memorySize = (): number => memory.size;
export const memoryKeys = (): string[] => [...memory.keys()];
