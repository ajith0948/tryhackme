import { beforeEach, describe, expect, test, vi } from "vitest";

const { getSessionUser, handleReview, hit } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  handleReview: vi.fn(),
  hit: vi.fn(),
}));
vi.mock("../../../src/accounts/auth", () => ({ getSessionUser }));
vi.mock("../../../src/accounts/limiter", () => ({ hit }));
vi.mock("../../../src/plug/server", () => ({ handleReview }));

import { POST } from "../../../src/app/api/review/route";

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/review", { method: "POST", headers, body: JSON.stringify({ text: "hello" }) });

beforeEach(() => {
  getSessionUser.mockReset();
  handleReview.mockReset();
  hit.mockReset();
  hit.mockResolvedValue({ allowed: true, retryAfter: 0 });
  handleReview.mockResolvedValue(Response.json({ fine: true }));
});

describe("POST /api/review: logged in or guest", () => {
  test("a guest gets the review, counted against the guest limit by address", async () => {
    getSessionUser.mockResolvedValue(null);
    const req = request({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" });
    const response = await POST(req);
    expect(response.status).toBe(200);
    expect(handleReview).toHaveBeenCalledWith(req);
    expect(hit).toHaveBeenCalledWith("guest-review:1.2.3.4", { max: 10, windowSeconds: 3600 });
  });

  test("on Vercel the guest's address comes from x-vercel-forwarded-for", async () => {
    getSessionUser.mockResolvedValue(null);
    await POST(request({ "x-forwarded-for": "6.6.6.6", "x-vercel-forwarded-for": "1.2.3.4" }));
    expect(hit).toHaveBeenCalledWith("guest-review:1.2.3.4", expect.anything());
  });

  test("a guest over the limit gets 429 with a way forward, and the engine is never called", async () => {
    getSessionUser.mockResolvedValue(null);
    hit.mockResolvedValue({ allowed: false, retryAfter: 100 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.message).toMatch(/Sign up free, or log in/);
    expect(handleReview).not.toHaveBeenCalled();
  });

  test("when the login cannot be checked (database down) the visitor is a guest, not a dead end", async () => {
    getSessionUser.mockRejectedValue(new Error("connection refused"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(hit).toHaveBeenCalled();
  });

  test("a logged-in person gets the review without the guest limit", async () => {
    getSessionUser.mockResolvedValue({ id: "u1" });
    const req = request();
    const response = await POST(req);
    expect(response.status).toBe(200);
    expect(handleReview).toHaveBeenCalledWith(req);
    expect(hit).not.toHaveBeenCalled();
  });
});
