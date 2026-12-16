/**
 * Saved chats are encrypted before they reach the database (AES-256-GCM), so someone who can open the database
 * reads nothing. Never log what goes in or comes out of here: it is the client's text.
 *
 * Stored as "v1." + base64url(iv) + "." + base64url(tag) + "." + base64url(ciphertext). The user id and chat id are
 * bound in as additional data, so a row copied to another user or another id cannot be opened.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/** The key from CHATS_KEY (32 random bytes in base64), or null when it is missing or the wrong size. */
export function chatsKey(value: string | undefined = process.env.CHATS_KEY): Buffer | null {
  if (!value) return null;
  const key = Buffer.from(value.trim(), "base64");
  return key.length === KEY_BYTES ? key : null;
}

const aad = (userId: string, id: string) => Buffer.from(`${userId}:${id}`, "utf8");

/** Encrypts `text` for this user's chat. Throws only when there is no usable key (a setup mistake, not user input). */
export function seal(userId: string, id: string, text: string, key: Buffer | null = chatsKey()): string {
  if (!key || key.length !== KEY_BYTES) throw new Error("CHATS_KEY is missing or not 32 bytes");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad(userId, id));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

/** The text, or null when anything is wrong (bad format, wrong key, wrong user or id, edited). Never throws. */
export function open(userId: string, id: string, data: string, key: Buffer | null = chatsKey()): string | null {
  try {
    if (!key || key.length !== KEY_BYTES || typeof data !== "string") return null;
    const parts = data.split(".");
    if (parts.length !== 4 || parts[0] !== VERSION) return null;
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(aad(userId, id));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
