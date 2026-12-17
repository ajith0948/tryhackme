/** Reads and writes the `chat` table. It holds only encrypted text (see chat-crypto.ts) and never looks inside it. */
import type { Pool } from "pg";
import { DEMO_ACCOUNT } from "@/lib/account-types";

export const MAX_CHATS = 100;

export interface StoredChat {
  id: string;
  /** The sealed text. */
  data: string;
}

/** "ok", "full" (the user already has MAX_CHATS others), or "no-user" (the account was deleted meanwhile). */
export type PutResult = "ok" | "full" | "no-user";

export interface ChatStore {
  /** The user's chats, newest first, at most MAX_CHATS. */
  list(userId: string): Promise<StoredChat[]>;
  put(userId: string, id: string, data: string): Promise<PutResult>;
  /** Also fine when the chat is already gone. */
  remove(userId: string, id: string): Promise<void>;
}

/** The part of `pg.Pool` used here. The pool is fetched on each call, because it is only made on first use. */
export type ChatPool = Pick<Pool, "query" | "connect">;

const FOREIGN_KEY_VIOLATION = "23503";

export function createChatStore(getPool: () => ChatPool): ChatStore {
  return {
    async list(userId) {
      const { rows } = await getPool().query<StoredChat>(
        `SELECT id, data FROM chat WHERE user_id = $1 ORDER BY updated_at DESC, id LIMIT ${MAX_CHATS}`,
        [userId],
      );
      return rows;
    },

    async put(userId, id, data) {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        // One writer per user at a time, so two requests arriving together cannot both pass the count below.
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [userId]);
        // The shared demo account never fills up: it keeps its newest MAX_CHATS - 1 others, so a new chat always fits.
        await client.query(
          `DELETE FROM chat WHERE user_id = $1 AND id <> $2
             AND EXISTS (SELECT 1 FROM "user" WHERE id = $1 AND lower(email) = $3)
             AND id NOT IN (SELECT id FROM chat WHERE user_id = $1 AND id <> $2 ORDER BY updated_at DESC LIMIT ${MAX_CHATS - 1})`,
          [userId, id, DEMO_ACCOUNT.email],
        );
        // An existing chat is always updated. A new one is added only while there is room.
        const { rowCount } = await client.query(
          `INSERT INTO chat (user_id, id, data)
           SELECT $1::text, $2::text, $3::text
           WHERE EXISTS (SELECT 1 FROM chat WHERE user_id = $1 AND id = $2)
              OR (SELECT count(*) FROM chat WHERE user_id = $1) < ${MAX_CHATS}
           ON CONFLICT (user_id, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
          [userId, id, data],
        );
        await client.query("COMMIT");
        return rowCount === 1 ? "ok" : "full";
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) return "no-user";
        throw error;
      } finally {
        client.release();
      }
    },

    async remove(userId, id) {
      await getPool().query("DELETE FROM chat WHERE user_id = $1 AND id = $2", [userId, id]);
    },
  };
}
