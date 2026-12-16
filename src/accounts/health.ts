/**
 * Is the site working? Anyone can ask, so the answer is kept for 30 seconds and calls made at the same moment share
 * one check. It never says why something is down: no error text, host or version.
 */
import { getPool } from "@/accounts/auth";
import { accountsReady, redisOn } from "@/accounts/config";
import { withRedis } from "@/accounts/redis";
import { aiStatus } from "@/engine/ai";

export interface Health {
  ok: boolean;
  database: "ok" | "down" | "off";
  redis: "ok" | "down" | "off";
  /** Is the AI key accepted? Google can still be too busy to answer a review. */
  ai: "ok" | "down" | "off";
}

const DATABASE_TIMEOUT_MS = 3_000;
const KEEP_MS = 30_000;

async function checkDatabase(): Promise<Health["database"]> {
  if (!accountsReady()) return "off";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), DATABASE_TIMEOUT_MS);
  });
  try {
    await Promise.race([getPool().query("SELECT 1"), timeout]);
    return "ok";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer);
  }
}

async function checkRedis(): Promise<Health["redis"]> {
  if (!redisOn()) return "off";
  const reply = await withRedis((redis) => redis.ping());
  return reply === undefined ? "down" : "ok";
}

async function check(): Promise<Health> {
  const [database, redis, ai] = await Promise.all([checkDatabase(), checkRedis(), aiStatus()]);
  // Redis or the AI down is not fatal: memory and the quick check take over.
  return { ok: database !== "down", database, redis, ai };
}

let kept: { at: number; health: Promise<Health> } | null = null;

export function getHealth(now: number = Date.now()): Promise<Health> {
  if (!kept || now - kept.at >= KEEP_MS) kept = { at: now, health: check() };
  return kept.health;
}

/** For tests. */
export function resetHealth(): void {
  kept = null;
}
