import { describe, expect, test } from "vitest";
import { argon2Sync, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "../../../src/accounts/password";

describe("passwords", () => {
  test("a hash is a standard Argon2id string with our settings", async () => {
    const hash = await hashPassword("correct horse 99");
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
    expect(hash).not.toContain("correct horse");
  });

  test("the right password verifies, a wrong one does not", async () => {
    const hash = await hashPassword("correct horse 99");
    expect(await verifyPassword({ hash, password: "correct horse 99" })).toBe(true);
    expect(await verifyPassword({ hash, password: "correct horse 98" })).toBe(false);
    expect(await verifyPassword({ hash, password: "" })).toBe(false);
  });

  test("the same password gives a different hash each time (random salt), and both verify", async () => {
    const a = await hashPassword("same password 1");
    const b = await hashPassword("same password 1");
    expect(a).not.toBe(b);
    expect(await verifyPassword({ hash: a, password: "same password 1" })).toBe(true);
    expect(await verifyPassword({ hash: b, password: "same password 1" })).toBe(true);
  });

  test("a long password and unicode work", async () => {
    const password = "pässwörd-日本語-".repeat(8);
    const hash = await hashPassword(password);
    expect(await verifyPassword({ hash, password })).toBe(true);
    expect(await verifyPassword({ hash, password: password + "x" })).toBe(false);
  });

  test("a hash that is broken answers false and never throws", async () => {
    const good = await hashPassword("whatever 12345");
    const [, , , , salt, tag] = good.split("$");
    const broken = [
      "",
      "plain text",
      "$argon2id$",
      "$argon2i$v=19$m=19456,t=2,p=1$" + salt + "$" + tag,
      "$argon2id$v=18$m=19456,t=2,p=1$" + salt + "$" + tag,
      "$argon2id$v=19$m=abc,t=2,p=1$" + salt + "$" + tag,
      "$argon2id$v=19$m=19456,t=2,p=1$$" + tag,
      "$argon2id$v=19$m=19456,t=2,p=1$" + salt + "$",
      "$argon2id$v=19$m=19456,t=2,p=1$!!!!$" + tag,
      // numbers that would make the server work for minutes or ask for gigabytes
      "$argon2id$v=19$m=99999999,t=2,p=1$" + salt + "$" + tag,
      "$argon2id$v=19$m=19456,t=999,p=1$" + salt + "$" + tag,
      "$argon2id$v=19$m=19456,t=2,p=0$" + salt + "$" + tag,
      "$argon2id$v=19$m=19456,t=2,p=1$" + salt + "$" + tag + "$extra",
    ];
    for (const hash of broken) expect(await verifyPassword({ hash, password: "whatever 12345" }), hash).toBe(false);
    expect(await verifyPassword({ hash: undefined as unknown as string, password: "x" })).toBe(false);
    expect(await verifyPassword({ hash: null as unknown as string, password: "x" })).toBe(false);
  });

  test("a hash with a changed tag does not verify", async () => {
    const good = await hashPassword("whatever 12345");
    const parts = good.split("$");
    parts[5] = (parts[5][0] === "A" ? "B" : "A") + parts[5].slice(1);
    expect(await verifyPassword({ hash: parts.join("$"), password: "whatever 12345" })).toBe(false);
  });

  test("a hash made with other numbers is read with those numbers", async () => {
    // Made with m=8192,t=1,p=2 by Node itself, so this proves the numbers are read from the string.
    const salt = randomBytes(16);
    const tag = argon2Sync("argon2id", { message: "other numbers 1", nonce: salt, memory: 8192, passes: 1, parallelism: 2, tagLength: 24 });
    const b64 = (b: Buffer) => b.toString("base64").replace(/=+$/, "");
    const hash = `$argon2id$v=19$m=8192,t=1,p=2$${b64(salt)}$${b64(tag)}`;
    expect(await verifyPassword({ hash, password: "other numbers 1" })).toBe(true);
    expect(await verifyPassword({ hash, password: "other numbers 2" })).toBe(false);
  });
});
