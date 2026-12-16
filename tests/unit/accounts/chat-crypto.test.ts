import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { chatsKey, open, seal } from "@/accounts/chat-crypto";

const key = randomBytes(32);

describe("seal and open", () => {
  test("gives back what went in, including non-English text", () => {
    const text = JSON.stringify({ text: "I need a website for my café — ₹5000 budget 🙂" });
    expect(open("u1", "c1", seal("u1", "c1", text, key), key)).toBe(text);
  });

  test("the stored form is v1.iv.tag.ciphertext and shows no readable text", () => {
    const sealed = seal("u1", "c1", "My secret bakery plan", key);
    const parts = sealed.split(".");
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe("v1");
    expect(Buffer.from(parts[1], "base64url")).toHaveLength(12);
    expect(Buffer.from(parts[2], "base64url")).toHaveLength(16);
    expect(sealed).not.toContain("secret");
    expect(Buffer.from(parts[3], "base64url").toString("utf8")).not.toContain("secret");
  });

  test("a new random iv each time, so the same text never looks the same", () => {
    expect(seal("u1", "c1", "same", key)).not.toBe(seal("u1", "c1", "same", key));
  });

  test("a row copied to another user or another chat id cannot be opened", () => {
    const sealed = seal("u1", "c1", "private", key);
    expect(open("u2", "c1", sealed, key)).toBeNull();
    expect(open("u1", "c2", sealed, key)).toBeNull();
  });

  test("the wrong key opens nothing", () => {
    expect(open("u1", "c1", seal("u1", "c1", "private", key), randomBytes(32))).toBeNull();
  });

  test("an edited row opens nothing", () => {
    const [v, iv, tag, body] = seal("u1", "c1", "private text", key).split(".");
    const flipped = Buffer.from(body, "base64url");
    flipped[0] ^= 1;
    expect(open("u1", "c1", [v, iv, tag, flipped.toString("base64url")].join("."), key)).toBeNull();
    expect(open("u1", "c1", [v, iv, Buffer.alloc(16).toString("base64url"), body].join("."), key)).toBeNull();
  });

  test("nonsense never throws, it returns null", () => {
    for (const data of ["", "v1", "v1...", "v2.a.b.c", "v1.AAAA.AAAA.AAAA", "x.y.z", "v1.a.b.c.d", "\u0000\u0001"]) {
      expect(open("u1", "c1", data, key)).toBeNull();
    }
    expect(open("u1", "c1", undefined as unknown as string, key)).toBeNull();
    expect(open("u1", "c1", "v1.a.b.c", null)).toBeNull();
  });

  test("sealing without a usable key throws, opening returns null", () => {
    expect(() => seal("u1", "c1", "x", null)).toThrow();
    expect(() => seal("u1", "c1", "x", randomBytes(16))).toThrow();
    expect(open("u1", "c1", seal("u1", "c1", "x", key), randomBytes(16))).toBeNull();
  });
});

describe("chatsKey", () => {
  test("reads 32 bytes of base64", () => {
    expect(chatsKey(randomBytes(32).toString("base64"))).toHaveLength(32);
  });
  afterEach(() => vi.unstubAllEnvs());

  test("is null when CHATS_KEY is not set", () => {
    vi.stubEnv("CHATS_KEY", "");
    expect(chatsKey()).toBeNull();
    expect(() => seal("u1", "c1", "x")).toThrow();
    expect(open("u1", "c1", "v1.a.b.c")).toBeNull();
  });
  test("is read from CHATS_KEY when no value is given", () => {
    vi.stubEnv("CHATS_KEY", randomBytes(32).toString("base64"));
    expect(open("u1", "c1", seal("u1", "c1", "hello"))).toBe("hello");
  });
  test("is null for anything else", () => {
    expect(chatsKey("")).toBeNull();
    expect(chatsKey("tooshort")).toBeNull();
    expect(chatsKey(randomBytes(31).toString("base64"))).toBeNull();
    expect(chatsKey(randomBytes(33).toString("base64"))).toBeNull();
  });
});
