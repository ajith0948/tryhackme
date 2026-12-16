import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DELETE, GET, PATCH, POST, PUT } from "../../../src/app/api/auth/[...all]/route";

const NAMES = ["DATABASE_URL", "BETTER_AUTH_SECRET", "CHATS_KEY"];

beforeEach(() => {
  for (const name of NAMES) vi.stubEnv(name, "");
});
afterEach(() => vi.unstubAllEnvs());

const url = (path: string) => `http://localhost:3000/api/auth/${path}`;

describe("the login route without keys", () => {
  test("get-session says nobody is logged in", async () => {
    const response = await GET(new Request(url("get-session")));
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  test("everything else says 503 in plain words", async () => {
    for (const [method, handler, path] of [
      ["POST", POST, "sign-in/email"],
      ["POST", POST, "sign-up/email"],
      ["GET", GET, "sign-in/social"],
      ["POST", POST, "request-password-reset"],
      ["PUT", PUT, "x"],
      ["PATCH", PATCH, "x"],
      ["DELETE", DELETE, "x"],
    ] as const) {
      const response = await handler(new Request(url(path), { method, body: method === "GET" ? undefined : "{}" }));
      expect(response.status, `${method} ${path}`).toBe(503);
      expect(await response.text()).toBe("Login is being set up. You can use BriefReady without it.");
      expect(response.headers.get("Content-Type")).toContain("text/plain");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  test("a site with some keys but not all is still guest-only", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://x");
    vi.stubEnv("BETTER_AUTH_SECRET", "s".repeat(32));
    const response = await POST(new Request(url("sign-in/email"), { method: "POST", body: "{}" }));
    expect(response.status).toBe(503);
  });
});
