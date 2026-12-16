/**
 * npm run db:setup: makes the tables for accounts. Safe to run twice.
 * Step 1: Better Auth's own tables (user, session, account, verification).
 * Step 2: the chat table. Never prints a key or the database address.
 */
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";
import { buildOptions } from "../src/accounts/auth";
import { authSecret, databaseUrl } from "../src/accounts/config";
import { chatsKey } from "../src/accounts/chat-crypto";

/** From docs/ACCOUNTS.md. The same text lives there. */
const CHAT_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS chat (
  user_id    text        NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id         text        NOT NULL,
  data       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS chat_user_updated ON chat (user_id, updated_at DESC);
`;

function missingKeys(): string[] {
  const missing: string[] = [];
  if (!databaseUrl()) missing.push("DATABASE_URL (the Neon connection string)");
  if (!authSecret()) missing.push("BETTER_AUTH_SECRET (32 random bytes)");
  if (!chatsKey(process.env.CHATS_KEY?.trim())) missing.push("CHATS_KEY (32 random bytes in base64, exactly 32 bytes)");
  return missing;
}

async function main(): Promise<number> {
  const missing = missingKeys();
  if (missing.length > 0) {
    console.error("Cannot set up the tables. These keys are missing or wrong:");
    for (const key of missing) console.error(`  - ${key}`);
    console.error("Put them in .env.local (see .env.example) and run it again.");
    return 1;
  }

  const pool = new Pool({ connectionString: databaseUrl(), max: 1, connectionTimeoutMillis: 10_000 });
  pool.on("error", () => {});
  try {
    try {
      await pool.query("SELECT 1");
    } catch (error) {
      // Only the short code: the message can hold the address of the database.
      const code = (error as { code?: unknown })?.code;
      console.error(`Step 1 failed: could not reach the database${typeof code === "string" ? ` (${code})` : ""}. Check DATABASE_URL.`);
      return 1;
    }

    const plan = await getMigrations(buildOptions(pool));
    const creating = plan.toBeCreated.length;
    const adding = plan.toBeAdded.length;
    if (creating + adding > 0) await plan.runMigrations();
    console.log(
      creating + adding > 0
        ? `Step 1 of 2: login tables ready (${creating} made, ${adding} changed).`
        : "Step 1 of 2: login tables are already up to date.",
    );

    await pool.query(CHAT_TABLE_SQL);
    console.log("Step 2 of 2: chat table ready.");
    console.log("Done.");
    return 0;
  } catch (error) {
    const { name } = error as Error;
    const code = (error as { code?: unknown })?.code;
    console.error(`Setup stopped: ${name}${typeof code === "string" ? ` (${code})` : ""}. Nothing was printed that could hold a key.`);
    return 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

main().then((code) => process.exit(code));
