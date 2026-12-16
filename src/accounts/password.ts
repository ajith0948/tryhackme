/**
 * Passwords are hashed with Argon2id from Node's own crypto (OWASP's first choice): 19 MiB of memory, 2 passes,
 * 1 lane. The result is a standard PHC string, so another tool can read it:
 *   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>   (salt and hash in base64 without "=")
 */
import { argon2, randomBytes, timingSafeEqual, type Argon2Parameters } from "node:crypto";
import { promisify } from "node:util";

const argon2Async = promisify(argon2) as (algorithm: "argon2id", parameters: Argon2Parameters) => Promise<Buffer>;

const MEMORY_KIB = 19_456;
const PASSES = 2;
const LANES = 1;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

// A stored hash is read back with the numbers inside it, so the settings can change later.
// These limits only stop a damaged row from making the server work for minutes.
const MAX_MEMORY_KIB = 256 * 1024;
const MAX_PASSES = 10;
const MAX_LANES = 8;

const b64 = (bytes: Buffer) => bytes.toString("base64").replace(/=+$/, "");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await argon2Async("argon2id", {
    message: password,
    nonce: salt,
    memory: MEMORY_KIB,
    passes: PASSES,
    parallelism: LANES,
    tagLength: HASH_BYTES,
  });
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${LANES}$${b64(salt)}$${b64(hash)}`;
}

interface Parsed {
  memory: number;
  passes: number;
  lanes: number;
  salt: Buffer;
  hash: Buffer;
}

const BASE64 = /^[A-Za-z0-9+/]+$/;

function parse(stored: string): Parsed | null {
  const parts = stored.split("$");
  // "", "argon2id", "v=19", "m=..,t=..,p=..", salt, hash
  if (parts.length !== 6 || parts[0] !== "" || parts[1] !== "argon2id" || parts[2] !== "v=19") return null;
  const numbers = /^m=(\d{1,7}),t=(\d{1,3}),p=(\d{1,3})$/.exec(parts[3]);
  if (!numbers || !BASE64.test(parts[4]) || !BASE64.test(parts[5])) return null;
  const memory = Number(numbers[1]);
  const passes = Number(numbers[2]);
  const lanes = Number(numbers[3]);
  const salt = Buffer.from(parts[4], "base64");
  const hash = Buffer.from(parts[5], "base64");
  if (memory < 8 * lanes || memory > MAX_MEMORY_KIB) return null;
  if (passes < 1 || passes > MAX_PASSES || lanes < 1 || lanes > MAX_LANES) return null;
  if (salt.length < 8 || hash.length < 4 || hash.length > 128) return null;
  return { memory, passes, lanes, salt, hash };
}

/** False for a wrong password and also for a hash that cannot be read. Never throws. */
export async function verifyPassword({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  try {
    const parsed = typeof hash === "string" ? parse(hash) : null;
    if (!parsed) return false;
    const attempt = await argon2Async("argon2id", {
      message: password,
      nonce: parsed.salt,
      memory: parsed.memory,
      passes: parsed.passes,
      parallelism: parsed.lanes,
      tagLength: parsed.hash.length,
    });
    return attempt.length === parsed.hash.length && timingSafeEqual(attempt, parsed.hash);
  } catch {
    return false;
  }
}
