import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn((...args: unknown[]) => ({ sendMail, args })) };
});
vi.mock("nodemailer", () => ({ default: { createTransport } }));

import {
  confirmCodeMail,
  passwordChangedMail,
  resetCodeMail,
  resetEmail,
  sendEmail,
} from "../../../src/accounts/email";

const person = { name: "Asha <script>alert(1)</script> & Co", email: "asha@example.com" };
const CODE = "482913";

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
    for (const mail of [confirmCodeMail(person, CODE), resetCodeMail(person, CODE), passwordChangedMail(person)]) {
      expect(mail.to).toBe("asha@example.com");
      expect(mail.subject.length).toBeGreaterThan(5);
      expect(mail.text.length).toBeGreaterThan(20);
      expect(mail.html).toContain("<p");
    }
  });

  test("the subjects start with the code", () => {
    expect(confirmCodeMail(person, CODE).subject).toBe("482913 is your BriefReady code");
    expect(resetCodeMail(person, CODE).subject).toBe("482913 is your BriefReady password code");
  });

  test("the code is alone on its line, with the rules, and there is no link", () => {
    for (const mail of [confirmCodeMail(person, CODE), resetCodeMail(person, CODE)]) {
      expect(mail.text.split("\n")).toContain(CODE);
      expect(mail.text).toContain("works for 10 minutes");
      expect(mail.text).toContain("If you didn't ask for this, ignore this email. Never share this code.");
      expect(mail.text).not.toContain("http");
      expect(mail.html).not.toContain("href");
      expect(mail.html).toContain(CODE);
    }
  });

  test("a name with markup, or anything that is not a name, gives a plain greeting (no tag, no message of their own)", () => {
    const mail = confirmCodeMail(person, CODE);
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("<p style=\"margin:0 0 12px\">Hi,</p>");
    expect(mail.text.startsWith("Hi,\n")).toBe(true);
  });

  test("a name that looks like a name stays, in any script", () => {
    for (const name of ["Asha", "José María O'Neil", "प्रिया शर्मा", "Anne-Marie d’Arc"]) {
      expect(resetCodeMail({ name, email: "a@b.co" }, CODE).text.startsWith(`Hi ${name},\n`)).toBe(true);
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
      const mail = confirmCodeMail({ name, email: "a@b.co" }, CODE);
      expect(mail.text.startsWith("Hi,\n"), name).toBe(true);
      expect(mail.html).not.toContain("evil.example/claim");
    }
  });

  test("no name gives a plain greeting", () => {
    expect(passwordChangedMail({ name: "", email: "a@b.co" }).text.startsWith("Hi,\n")).toBe(true);
  });
});

describe("sending", () => {
  test("with Gmail it goes through nodemailer, with the spaces of the app password removed", async () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" });
    sendMail.mockResolvedValue({ accepted: ["me@x.co"], rejected: [] });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const mail = confirmCodeMail(person, CODE);
    await sendEmail(mail, "confirm code");
    expect(info.mock.calls.flat().join(" ")).toBe("[email] confirm code: accepted 1, rejected 0");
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
    await sendEmail(resetCodeMail(person, CODE));
    await sendEmail(resetCodeMail(person, CODE));
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  test("a failure never throws and never prints the address or the message", async () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcdefghijklmnop" });
    sendMail.mockRejectedValue(Object.assign(new Error("550 asha@example.com rejected"), { code: "EENVELOPE" }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendEmail(resetCodeMail(person, CODE))).resolves.toBeUndefined();
    const printed = error.mock.calls.flat().join(" ");
    expect(printed).toContain("EENVELOPE");
    expect(printed).not.toContain("asha@example.com");
    expect(printed).not.toContain("abcdefghijklmnop");
  });

  test("on a laptop without Gmail the email is printed, code included", async () => {
    env({ NODE_ENV: "development" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendEmail(confirmCodeMail(person, CODE));
    expect(sendMail).not.toHaveBeenCalled();
    const printed = info.mock.calls.flat().join(" ");
    expect(printed).toContain("[email] to: asha@example.com");
    expect(printed).toContain(CODE);
  });

  test("in production without Gmail nothing is sent and the code is not printed", async () => {
    env({ NODE_ENV: "production" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await sendEmail(confirmCodeMail(person, CODE));
    expect(sendMail).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(" ")).not.toContain(CODE);
    expect(warn.mock.calls.flat().join(" ")).not.toContain("asha@example.com");
  });
});
