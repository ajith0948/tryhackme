import { beforeEach, describe, expect, test, vi } from "vitest";

const { getSessionUser, handleReview } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  handleReview: vi.fn(),
}));
vi.mock("../../../src/accounts/auth", () => ({ getSessionUser }));
vi.mock("../../../src/plug/server", () => ({ handleReview }));

import { POST } from "../../../src/app/api/review/route";

const request = () => new Request("http://localhost:3000/api/review", { method: "POST", body: JSON.stringify({ text: "hello" }) });

beforeEach(() => {
  getSessionUser.mockReset();
  handleReview.mockReset();
  handleReview.mockResolvedValue(Response.json({ fine: true }));
});

describe("POST /api/review needs a login", () => {
  test("a visitor gets 401 and the engine is never called", async () => {
    getSessionUser.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: "bad_request", message: "Please log in to use BriefReady." } });
    expect(handleReview).not.toHaveBeenCalled();
  });

  test("when the login cannot be checked (database down) the answer is 503, not 'logged out'", async () => {
    getSessionUser.mockRejectedValue(new Error("connection refused"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "bad_request", message: "We couldn't check your login. Please try again." } });
    expect(handleReview).not.toHaveBeenCalled();
  });

  test("a logged-in person gets the review", async () => {
    getSessionUser.mockResolvedValue({ id: "u1" });
    const req = request();
    const response = await POST(req);
    expect(response.status).toBe(200);
    expect(handleReview).toHaveBeenCalledWith(req);
  });
});
