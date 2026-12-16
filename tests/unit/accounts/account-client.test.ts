import { beforeEach, describe, expect, test, vi } from "vitest";

// A pretend Better Auth client: each call returns what the test sets.
const { client, session } = vi.hoisted(() => {
  type State = { data: { user: { id: string; name: string; email: string } } | null; isPending: boolean };
  const listeners = new Set<() => void>();
  const refetch = vi.fn();
  let state: State = { data: null, isPending: true };
  /** Who is logged in, the way Better Auth's own store tells it. */
  const session = {
    refetch,
    listeners,
    set(next: Partial<State>) {
      state = { ...state, ...next };
      listeners.forEach((listener) => listener());
    },
    get: () => ({ ...state, refetch }),
    subscribe(listener: () => void) {
      listeners.add(listener);
      listener();
      return () => listeners.delete(listener);
    },
  };
  const client = {
    signIn: { email: vi.fn(), social: vi.fn() },
    signUp: { email: vi.fn() },
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    sendVerificationEmail: vi.fn(),
    signOut: vi.fn(),
    deleteUser: vi.fn(),
    getSession: vi.fn(),
    listAccounts: vi.fn(),
    useSession: session,
  };
  return { client, session };
});
vi.mock("better-auth/client", () => ({ createAuthClient: () => client }));

import {
  deleteAccount,
  finishSignIn,
  requestReset,
  resendVerification,
  resetPassword,
  signIn,
  signInWith,
  signOut,
  signUp,
  tellConfirmed,
  watchAccount,
  watchConfirmed,
} from "../../../src/lib/account-client";

/** A pretend BroadcastChannel: a message goes to every other open channel with the same name. */
function fakeChannels() {
  const channels: FakeChannel[] = [];
  class FakeChannel {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    closed = false;
    constructor(public name: string) {
      channels.push(this);
    }
    postMessage(data: unknown) {
      for (const other of channels) {
        if (other !== this && !other.closed && other.name === this.name) other.onmessage?.({ data });
      }
    }
    close() {
      this.closed = true;
    }
  }
  vi.stubGlobal("BroadcastChannel", FakeChannel);
  return { channels, FakeChannel };
}

const error = (status: number, code?: string) => ({ error: { status, code, message: "raw words from the server" } });

const WRONG = { ok: false, code: "wrong_login", message: "That email and password don't match." };
const NOT_VERIFIED = { ok: false, code: "not_verified", message: "Open the link in your email first." };
const TOO_MANY = { ok: false, code: "too_many", message: "Too many tries. Please wait a few minutes and try again." };
const NOT_SET_UP = { ok: false, code: "not_set_up", message: "Login is being set up. You can use BriefReady without it." };

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of [client.signIn.email, client.signUp.email, client.requestPasswordReset, client.resetPassword, client.sendVerificationEmail, client.signOut, client.deleteUser]) {
    fn.mockResolvedValue({ data: {}, error: null });
  }
  vi.unstubAllGlobals();
});

describe("signIn", () => {
  test("success", async () => {
    expect(await signIn({ email: " a@b.co ", password: "pw" })).toEqual({ ok: true });
    expect(client.signIn.email).toHaveBeenCalledWith({ email: "a@b.co", password: "pw" });
  });

  test("the exact words for each failure", async () => {
    client.signIn.email.mockResolvedValue(error(401, "INVALID_EMAIL_OR_PASSWORD"));
    expect(await signIn({ email: "a@b.co", password: "x" })).toEqual(WRONG);
    client.signIn.email.mockResolvedValue(error(403, "EMAIL_NOT_VERIFIED"));
    expect(await signIn({ email: "a@b.co", password: "x" })).toEqual(NOT_VERIFIED);
    client.signIn.email.mockResolvedValue(error(429));
    expect(await signIn({ email: "a@b.co", password: "x" })).toEqual(TOO_MANY);
    client.signIn.email.mockResolvedValue(error(503));
    expect(await signIn({ email: "a@b.co", password: "x" })).toEqual(NOT_SET_UP);
    client.signIn.email.mockResolvedValue(error(400, "INVALID_EMAIL"));
    expect(await signIn({ email: "nope", password: "x" })).toMatchObject({ ok: false, code: "bad_email" });
    client.signIn.email.mockResolvedValue(error(500));
    expect(await signIn({ email: "a@b.co", password: "x" })).toEqual({ ok: false, code: "failed", message: "Something went wrong. Please try again." });
  });

  test("never throws, and never shows the server's raw words", async () => {
    client.signIn.email.mockRejectedValue(new Error("network down: secret detail"));
    const outcome = await signIn({ email: "a@b.co", password: "x" });
    expect(outcome).toMatchObject({ ok: false, code: "failed" });
    expect(JSON.stringify(outcome)).not.toContain("secret detail");
    client.signIn.email.mockResolvedValue(error(401, "INVALID_EMAIL_OR_PASSWORD"));
    expect(JSON.stringify(await signIn({ email: "a@b.co", password: "x" }))).not.toContain("raw words");
  });
});

describe("signUp", () => {
  test("sends the name, email and password, and the link ends at /auth/done?from=email", async () => {
    expect(await signUp({ name: " Asha ", email: " a@b.co ", password: "long enough 1" })).toEqual({ ok: true });
    expect(client.signUp.email).toHaveBeenCalledWith({
      name: "Asha",
      email: "a@b.co",
      password: "long enough 1",
      callbackURL: "/auth/done?from=email",
    });
  });

  test("a name over 100 letters is cut before it is sent (the server refuses more)", async () => {
    await signUp({ name: "A".repeat(150), email: "a@b.co", password: "long enough 1" });
    expect(client.signUp.email).toHaveBeenCalledWith(expect.objectContaining({ name: "A".repeat(100) }));
  });

  test("no name: the first part of the email is used", async () => {
    await signUp({ name: "  ", email: "asha@b.co", password: "long enough 1" });
    expect(client.signUp.email).toHaveBeenCalledWith(expect.objectContaining({ name: "asha" }));
  });

  test("a password under 10 or over 128 characters is refused before any request", async () => {
    expect(await signUp({ name: "A", email: "a@b.co", password: "123456789" })).toMatchObject({ ok: false, code: "weak_password" });
    expect(await signUp({ name: "A", email: "a@b.co", password: "x".repeat(129) })).toMatchObject({ ok: false, code: "weak_password" });
    expect(client.signUp.email).not.toHaveBeenCalled();
    expect(await signUp({ name: "A", email: "a@b.co", password: "1234567890" })).toEqual({ ok: true });
  });

  test("the server's own password errors map too", async () => {
    client.signUp.email.mockResolvedValue(error(400, "PASSWORD_TOO_SHORT"));
    expect(await signUp({ name: "A", email: "a@b.co", password: "1234567890" })).toMatchObject({ code: "weak_password" });
    client.signUp.email.mockResolvedValue(error(429));
    expect(await signUp({ name: "A", email: "a@b.co", password: "1234567890" })).toEqual(TOO_MANY);
  });
});

describe("the other actions", () => {
  test("requestReset sends the email and where to come back to", async () => {
    expect(await requestReset(" a@b.co ")).toEqual({ ok: true });
    expect(client.requestPasswordReset).toHaveBeenCalledWith({ email: "a@b.co", redirectTo: "/reset-password" });
  });

  test("resetPassword: link problems say the link expired", async () => {
    expect(await resetPassword({ token: "t", password: "long enough 1" })).toEqual({ ok: true });
    expect(client.resetPassword).toHaveBeenCalledWith({ newPassword: "long enough 1", token: "t" });
    client.resetPassword.mockResolvedValue(error(400, "INVALID_TOKEN"));
    expect(await resetPassword({ token: "t", password: "long enough 1" })).toEqual({
      ok: false,
      code: "link_expired",
      message: "This link has expired. Ask for a new one.",
    });
    expect(await resetPassword({ token: "t", password: "short" })).toMatchObject({ code: "weak_password" });
  });

  test("resendVerification", async () => {
    expect(await resendVerification("a@b.co")).toEqual({ ok: true });
    expect(client.sendVerificationEmail).toHaveBeenCalledWith({ email: "a@b.co", callbackURL: "/auth/done?from=email" });
    client.sendVerificationEmail.mockResolvedValue(error(429));
    expect(await resendVerification("a@b.co")).toEqual(TOO_MANY);
  });

  test("signOut", async () => {
    expect(await signOut()).toEqual({ ok: true });
    client.signOut.mockRejectedValue(new Error("x"));
    expect(await signOut()).toMatchObject({ ok: false, code: "failed" });
  });

  test("deleteAccount sends the password only when there is one, and maps the errors", async () => {
    await deleteAccount({ password: "pw pw pw pw" });
    expect(client.deleteUser).toHaveBeenLastCalledWith({ password: "pw pw pw pw" });
    await deleteAccount({});
    expect(client.deleteUser).toHaveBeenLastCalledWith({});
    client.deleteUser.mockResolvedValue(error(400, "INVALID_PASSWORD"));
    expect(await deleteAccount({ password: "x" })).toMatchObject({ ok: false, code: "wrong_login" });
    client.deleteUser.mockResolvedValue(error(400, "SESSION_EXPIRED"));
    expect(await deleteAccount({})).toMatchObject({ ok: false, code: "log_in_again" });
  });
});

describe("signInWith", () => {
  /** A pretend browser: window.open, window.close, BroadcastChannel. */
  function browser(options: { blocked?: boolean } = {}) {
    const small = { closed: false, location: { href: "" }, close: vi.fn(() => (small.closed = true)) };
    const channels: FakeChannel[] = [];
    class FakeChannel {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor(public name: string) {
        channels.push(this);
      }
      postMessage(data: unknown) {
        for (const other of channels) if (other !== this && other.name === this.name) other.onmessage?.({ data });
      }
      close() {
        channels.splice(channels.indexOf(this), 1);
      }
    }
    const open = vi.fn<(url: string, name: string, features: string) => unknown>(() => (options.blocked ? null : small));
    vi.stubGlobal("window", { open, close: vi.fn(), screenX: 0, screenY: 0, outerWidth: 1200, outerHeight: 800 });
    vi.stubGlobal("BroadcastChannel", FakeChannel);
    return { small, open, channels, FakeChannel };
  }

  test("the small window opens in the same click, before anything is awaited", () => {
    const { open } = browser();
    client.signIn.social.mockReturnValue(new Promise(() => {}));
    void signInWith("google");
    // Called synchronously: nothing has been awaited yet.
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][2]).toContain("popup");
  });

  test("it sends the window to the provider's address and finishes when /auth/done speaks", async () => {
    const { small, FakeChannel } = browser();
    client.signIn.social.mockResolvedValue({ data: { url: "https://accounts.google.com/o/oauth2/v2/auth?state=1", redirect: false }, error: null });
    const outcome = signInWith("google");
    await vi.waitFor(() => expect(small.location.href).toBe("https://accounts.google.com/o/oauth2/v2/auth?state=1"));
    expect(client.signIn.social).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "google",
        disableRedirect: true,
        callbackURL: "/auth/done?window=small",
        errorCallbackURL: "/auth/done?window=small",
      }),
    );
    // /auth/done, in the small window, calls finishSignIn():
    new FakeChannel("briefready-account").postMessage({ kind: "signed-in" });
    expect(await outcome).toEqual({ ok: true });
  });

  test("finishSignIn tells the first tab through the channel 'briefready-account', then closes the window", () => {
    const { channels, FakeChannel } = browser();
    const heard = vi.fn();
    const listener = new FakeChannel("briefready-account");
    listener.onmessage = heard;
    expect(channels).toHaveLength(1);
    finishSignIn(true);
    expect(heard).toHaveBeenCalledWith({ data: { kind: "signed-in" } });
    expect((globalThis as unknown as { window: { close: () => void } }).window.close).toHaveBeenCalled();
  });

  test("a tab opened from the email link tells the first tab too, and stays open", () => {
    const { FakeChannel } = browser();
    const heard = vi.fn();
    new FakeChannel("briefready-account").onmessage = heard;
    finishSignIn(false);
    expect(heard).toHaveBeenCalledWith({ data: { kind: "signed-in" } });
    expect((globalThis as unknown as { window: { close: () => void } }).window.close).not.toHaveBeenCalled();
  });

  test("closing the window gives 'cancelled' with the provider's name", async () => {
    vi.useFakeTimers();
    try {
      const { small } = browser();
      client.signIn.social.mockResolvedValue({ data: { url: "https://github.com/login/oauth/authorize?state=1" }, error: null });
      client.getSession.mockResolvedValue({ data: null });
      const outcome = signInWith("github");
      await vi.advanceTimersByTimeAsync(1_000);
      small.closed = true;
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await outcome).toEqual({ ok: false, code: "cancelled", message: "GitHub sign-in was closed." });
    } finally {
      vi.useRealTimers();
    }
  });

  test("the Google message is the same words", async () => {
    vi.useFakeTimers();
    try {
      const { small } = browser();
      client.signIn.social.mockResolvedValue({ data: { url: "https://accounts.google.com/x" }, error: null });
      client.getSession.mockResolvedValue({ data: null });
      const outcome = signInWith("google");
      await vi.advanceTimersByTimeAsync(1_000);
      small.closed = true;
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await outcome).toMatchObject({ code: "cancelled", message: "Google sign-in was closed." });
    } finally {
      vi.useRealTimers();
    }
  });

  test("a window that read as closed too early still succeeds if the server says logged in", async () => {
    vi.useFakeTimers();
    try {
      const { small } = browser();
      client.signIn.social.mockResolvedValue({ data: { url: "https://accounts.google.com/x" }, error: null });
      client.getSession.mockResolvedValue({ data: { user: { id: "u1" } } });
      const outcome = signInWith("google");
      await vi.advanceTimersByTimeAsync(500);
      small.closed = true;
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await outcome).toEqual({ ok: true });
    } finally {
      vi.useRealTimers();
    }
  });

  test("a blocked small window: nothing leaves the page until the person asks for the same tab", async () => {
    browser({ blocked: true });
    client.signIn.social.mockResolvedValue({ data: { url: "https://accounts.google.com/x", redirect: true }, error: null });
    // The first call asks no one and sends no one: the chats are still on the screen.
    expect(await signInWith("google")).toMatchObject({ ok: false, code: "blocked" });
    expect(client.signIn.social).not.toHaveBeenCalled();
    // The person chose "Go on in this tab": the page goes to the provider, and a login that worked comes back to the app.
    expect(await signInWith("google", true)).toEqual({ ok: true });
    expect(client.signIn.social).toHaveBeenCalledWith(
      expect.objectContaining({ disableRedirect: false, callbackURL: "/", errorCallbackURL: "/auth/done" }),
    );
  });

  test("a server error closes the small window and says why", async () => {
    const { small } = browser();
    client.signIn.social.mockResolvedValue(error(404, "PROVIDER_NOT_FOUND"));
    expect(await signInWith("google")).toEqual(NOT_SET_UP);
    expect(small.close).toHaveBeenCalled();
    client.signIn.social.mockResolvedValue(error(429));
    expect(await signInWith("github")).toEqual(TOO_MANY);
  });

  test("a network failure never throws", async () => {
    const { small } = browser();
    client.signIn.social.mockRejectedValue(new Error("offline"));
    expect(await signInWith("google")).toMatchObject({ ok: false, code: "failed" });
    expect(small.close).toHaveBeenCalled();
  });
});

describe("watchAccount", () => {
  const asha = { id: "u1", name: "Asha", email: "asha@b.co" };
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    session.listeners.clear();
    session.set({ data: null, isPending: true });
    client.listAccounts.mockResolvedValue({ data: [{ providerId: "credential" }] });
  });

  test("a guest: loading until the first answer, and never again while it keeps checking", () => {
    const told = vi.fn();
    watchAccount(told);
    expect(told).toHaveBeenLastCalledWith({ user: null, loading: true, refresh: expect.any(Function) });
    session.set({ isPending: false });
    expect(told).toHaveBeenLastCalledWith({ user: null, loading: false, refresh: expect.any(Function) });
    // Better Auth checks again when the tab gets focus, and says pending each time.
    session.set({ isPending: true });
    session.set({ isPending: false });
    expect(told).toHaveBeenCalledTimes(2);
    expect(client.listAccounts).not.toHaveBeenCalled();
  });

  test("logged in: the person, then whether they have a password, asked once", async () => {
    const told = vi.fn();
    client.listAccounts.mockResolvedValue({ data: [{ providerId: "google" }] });
    watchAccount(told);
    session.set({ data: { user: asha }, isPending: false });
    // Not known yet: assume a password.
    expect(told.mock.lastCall![0]).toMatchObject({ user: { ...asha, hasPassword: true }, loading: false });
    await settled();
    expect(told.mock.lastCall![0]).toMatchObject({ user: { ...asha, hasPassword: false } });
    session.set({ data: { user: { ...asha } } });
    await settled();
    expect(client.listAccounts).toHaveBeenCalledTimes(1);
    session.set({ data: null });
    expect(told.mock.lastCall![0]).toMatchObject({ user: null, loading: false });
  });

  test("the list of logins cannot be read: assume a password", async () => {
    const told = vi.fn();
    client.listAccounts.mockRejectedValue(new Error("offline"));
    watchAccount(told);
    session.set({ data: { user: asha }, isPending: false });
    await settled();
    expect(told.mock.lastCall![0]).toMatchObject({ user: { hasPassword: true } });
  });

  test("another tab logs in or out: the server is asked again, from the database", () => {
    const channels: { onmessage: ((event: { data: unknown }) => void) | null; close: () => void }[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        onmessage: ((event: { data: unknown }) => void) | null = null;
        close = vi.fn();
        constructor() {
          channels.push(this);
        }
      },
    );
    const told = vi.fn();
    const stop = watchAccount(told);
    channels[0].onmessage!({ data: { kind: "signed-in" } });
    expect(session.refetch).toHaveBeenLastCalledWith({ query: { disableCookieCache: true } });
    stop();
    expect(channels[0].close).toHaveBeenCalled();
    expect(session.listeners.size).toBe(0);
  });

  test("a 'confirmed' from the email link does not ask the server again", () => {
    const { FakeChannel } = fakeChannels();
    const stop = watchAccount(vi.fn());
    const sender = new FakeChannel("briefready-account");
    sender.postMessage({ kind: "confirmed" });
    expect(session.refetch).not.toHaveBeenCalled();
    // The other two still do.
    sender.postMessage({ kind: "signed-out" });
    expect(session.refetch).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("the link in the email", () => {
  test("tellConfirmed sends the word 'confirmed' and nothing else", () => {
    const { FakeChannel } = fakeChannels();
    const heard = vi.fn();
    new FakeChannel("briefready-account").onmessage = heard;
    tellConfirmed();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith({ data: { kind: "confirmed" } });
  });

  test("watchConfirmed fires for 'confirmed' only, and stops once its function is called", () => {
    const { FakeChannel } = fakeChannels();
    const onConfirmed = vi.fn();
    const stop = watchConfirmed(onConfirmed);
    const sender = new FakeChannel("briefready-account");
    sender.postMessage({ kind: "signed-in" });
    sender.postMessage({ kind: "signed-out" });
    expect(onConfirmed).not.toHaveBeenCalled();
    sender.postMessage({ kind: "confirmed" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    stop();
    sender.postMessage({ kind: "confirmed" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  test("without BroadcastChannel, watchConfirmed does nothing and its stop function is safe", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const stop = watchConfirmed(vi.fn());
    expect(() => stop()).not.toThrow();
  });
});
