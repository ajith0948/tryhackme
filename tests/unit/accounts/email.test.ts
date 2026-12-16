import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn((...args: unknown[]) => ({ sendMail, args })) };
});
vi.mock("nodemailer", () => ({ default: { createTransport } }));

import {
  passwordChangedMail,
  resetEmail,
  resetMail,
  sendEmail,
  triedToSignUpMail,
  verificationMail,
} from "../../../src/accounts/email";

const person = { name: "Asha <script>alert(1)</script> & Co", email: "asha@example.com" };
const URL_WITH_QUERY = "http://localhost:3000/api/auth/verify-email?token=abc.def&callbackURL=%2Fauth%2Fdone";

function env(set: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  vi.stubEnv("GMAIL_USER", "");
  vi.stubEnv("GMAIL_APP_PASSWORD", "");
  vi.stubEnv("G_MAIL_ID", "");
  vi.stubEnv("APP_PASSWORD", "");
  vi.stubEnv("NODE_ENV", "test");
  for (const [name, value] of Object.entries(set)) vi.stubEnv(name, value);
}

beforeEach(() => {
  sendMail.mockReset();
  createTransport.mockClear();
  resetEmail();
  env();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("the texts", () => {
  test("every email has plain text and HTML, and goes to the person", () => {
    for (const mail of [
      verificationMail(person, URL_WITH_QUERY),
      resetMail(person, URL_WITH_QUERY),
      triedToSignUpMail(person),
      passwordChangedMail(person),
    ]) {
      expect(mail.to).toBe("asha@example.com");
      expect(mail.subject.length).toBeGreaterThan(5);
      expect(mail.text.length).toBeGreaterThan(20);
      expect(mail.html).toContain("<p");
    }
  });

  test("a name with markup, or anything that is not a name, gives a plain greeting (no tag, no message of their own)", () => {
    const mail = verificationMail(person, URL_WITH_QUERY);
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("<p style=\"margin:0 0 12px\">Hi,</p>");
    expect(mail.text.startsWith("Hi,\n")).toBe(true);
  });

  test("a name that looks like a name stays, in any script", () => {
    for (const name of ["Asha", "José María O'Neil", "प्रिया शर्मा", "Anne-Marie d’Arc"]) {
      expect(resetMail({ name, email: "a@b.co" }, URL_WITH_QUERY).text.startsWith(`Hi ${name},\n`)).toBe(true);
    }
  });

  test("a web address or a sentence in the name is never put in the greeting", () => {
    for (const name of [
      "you won 500 USD. Claim it: http://evil.example/claim",
      "evil.example",
      "Asha, click here",
      "a b c d e",
      "A".repeat(41),
      "A\nB".repeat(100),
    ]) {
      const mail = verificationMail({ name, email: "a@b.co" }, URL_WITH_QUERY);
      expect(mail.text.startsWith("Hi,\n"), name).toBe(true);
      expect(mail.html).not.toContain("evil.example/claim");
    }
  });

  test("no name gives a plain greeting", () => {
    expect(passwordChangedMail({ name: "", email: "a@b.co" }).text.startsWith("Hi,\n")).toBe(true);
  });

  test("the link is in both parts, and its & is escaped in the HTML", () => {
    const mail = verificationMail(person, URL_WITH_QUERY);
    expect(mail.text).toContain(URL_WITH_QUERY);
    expect(mail.html).toContain('href="http://localhost:3000/api/auth/verify-email?token=abc.def&amp;callbackURL=%2Fauth%2Fdone"');
  });

  test("the words say how long each link lives", () => {
    expect(verificationMail(person, URL_WITH_QUERY).text).toContain("1 hour");
    expect(resetMail(person, URL_WITH_QUERY).text).toContain("30 minutes");
  });

  test("the 'someone tried' email has no link, and says to log in", () => {
    const mail = triedToSignUpMail(person);
    expect(mail.text).not.toContain("http");
    expect(mail.text).toContain("log in instead");
    expect(mail.text).not.toContain("first email we sent");
  });
});

describe("sending", () => {
  test("with Gmail it goes through nodemailer, with the spaces of the app password removed", async () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" });
    sendMail.mockResolvedValue({});
    const mail = verificationMail(person, URL_WITH_QUERY);
    await sendEmail(mail);
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport.mock.calls[0][0]).toMatchObject({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: "me@gmail.com", pass: "abcdefghijklmnop" },
    });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: "BriefReady <me@gmail.com>", to: mail.to, subject: mail.subject, text: mail.text, html: mail.html }));
  });

  test("the connection is reused", async () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcdefghijklmnop" });
    sendMail.mockResolvedValue({});
    await sendEmail(resetMail(person, URL_WITH_QUERY));
    await sendEmail(resetMail(person, URL_WITH_QUERY));
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  test("a failure never throws and never prints the address or the message", async () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcdefghijklmnop" });
    sendMail.mockRejectedValue(Object.assign(new Error("550 asha@example.com rejected"), { code: "EENVELOPE" }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendEmail(resetMail(person, URL_WITH_QUERY))).resolves.toBeUndefined();
    const printed = error.mock.calls.flat().join(" ");
    expect(printed).toContain("EENVELOPE");
    expect(printed).not.toContain("asha@example.com");
    expect(printed).not.toContain("abcdefghijklmnop");
  });

  test("on a laptop without Gmail the email is printed, link included", async () => {
    env({ NODE_ENV: "development" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendEmail(verificationMail(person, URL_WITH_QUERY));
    expect(sendMail).not.toHaveBeenCalled();
    const printed = info.mock.calls.flat().join(" ");
    expect(printed).toContain("[email] to: asha@example.com");
    expect(printed).toContain(URL_WITH_QUERY);
  });

  test("in production without Gmail nothing is sent and the link is not printed", async () => {
    env({ NODE_ENV: "production" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await sendEmail(verificationMail(person, URL_WITH_QUERY));
    expect(sendMail).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(" ")).not.toContain("token=");
    expect(warn.mock.calls.flat().join(" ")).not.toContain("asha@example.com");
  });
});
