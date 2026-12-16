/**
 * Reads the keys. Every function reads process.env when it is called, never at import time, so `next build` works
 * without keys and a changed .env.local is seen at once. A blank value counts as missing.
 */
import { chatsKey } from "@/accounts/chat-crypto";
import type { LoginMethods } from "@/lib/account-types";

function value(name: string): string | undefined {
  const text = process.env[name]?.trim();
  return text ? text : undefined;
}

/** Both keys of a pair, or null if either is missing. */
function pair(first: string, second: string): { first: string; second: string } | null {
  const a = value(first);
  const b = value(second);
  return a && b ? { first: a, second: b } : null;
}

export const databaseUrl = () => value("DATABASE_URL");
export const authSecret = () => value("BETTER_AUTH_SECRET");

/** The address of the site. Used in the links we email and for cookies. */
export function authUrl(): string {
  const set = value("BETTER_AUTH_URL");
  if (set) return set.replace(/\/+$/, "");
  const vercel = value("VERCEL_PROJECT_PRODUCTION_URL") ?? value("VERCEL_URL");
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

/** Addresses the site may be opened at. On a laptop, localhost and 127.0.0.1 both work. */
export function trustedOrigins(): string[] {
  let url: URL;
  try {
    url = new URL(authUrl());
  } catch {
    return [];
  }
  const origins = [url.origin];
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    const port = url.port ? `:${url.port}` : "";
    origins.push(`${url.protocol}//localhost${port}`, `${url.protocol}//127.0.0.1${port}`);
  }
  return [...new Set(origins)];
}

/**
 * Gmail shows app passwords in groups of four ("abcd efgh ijkl mnop"). The spaces are not part of it.
 * G_MAIL_ID and APP_PASSWORD are the names the team already used, so they work too.
 */
export function gmail(): { user: string; password: string } | null {
  const keys = pair("GMAIL_USER", "GMAIL_APP_PASSWORD") ?? pair("G_MAIL_ID", "APP_PASSWORD");
  return keys ? { user: keys.first, password: keys.second.replace(/\s+/g, "") } : null;
}

/** Vercel's names (KV_REST_API_*) are read too. */
export function redisKeys(): { url: string; token: string } | null {
  const url = value("UPSTASH_REDIS_REST_URL") ?? value("KV_REST_API_URL");
  const token = value("UPSTASH_REDIS_REST_TOKEN") ?? value("KV_REST_API_TOKEN");
  return url && token ? { url, token } : null;
}

/** Cloudflare Turnstile (the robot check). Both keys or none. */
export function turnstileKeys(): { siteKey: string; secretKey: string } | null {
  const keys = pair("TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY");
  return keys ? { siteKey: keys.first, secretKey: keys.second } : null;
}

export const redisOn = (): boolean => redisKeys() !== null;

export const isProduction = (): boolean => process.env.NODE_ENV === "production";
export const isDevelopment = (): boolean => process.env.NODE_ENV === "development";
export const onVercel = (): boolean => Boolean(value("VERCEL"));

/** Database, signing secret and a CHATS_KEY of exactly 32 bytes. Without all three the site is guest-only. */
export function accountsReady(): boolean {
  return Boolean(databaseUrl() && authSecret() && chatsKey(value("CHATS_KEY") ?? ""));
}

/** On a laptop without Gmail the email is printed in the terminal instead. Never in production. */
export const emailCanBeSent = (): boolean => gmail() !== null || isDevelopment();

export function loginMethods(): LoginMethods {
  const ready = accountsReady();
  const email = ready && emailCanBeSent();
  return {
    email,
    google: ready && pair("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET") !== null,
    github: ready && pair("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET") !== null,
    turnstileSiteKey: email ? (turnstileKeys()?.siteKey ?? null) : null,
  };
}

export function socialKeys(provider: "google" | "github"): { clientId: string; clientSecret: string } | null {
  const keys =
    provider === "google"
      ? pair("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET")
      : pair("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET");
  return keys ? { clientId: keys.first, clientSecret: keys.second } : null;
}
