/**
 * The three emails and the way they leave. Plain text plus a simple HTML copy.
 *
 * With Gmail set, they go out through nodemailer. On a laptop without Gmail, the email is printed in the terminal
 * so the code can be tried. In production without Gmail nothing is sent and nothing is printed: a code in an email
 * is a key to an account and must not end up in a log.
 */
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { gmail, isDevelopment } from "@/accounts/config";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface Person {
  name?: string | null;
  email: string;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/**
 * A name goes into the greeting. Anyone can type it, and the email goes to somebody else, so it is used only when it
 * looks like a name: letters, a few words. A web address or a sentence would be our own mail carrying their message.
 */
const LOOKS_LIKE_A_NAME = /^[\p{L}\p{M}'’-]+( [\p{L}\p{M}'’-]+){0,3}$/u;
function greeting(person: Person): { text: string; html: string } {
  const typed = (person.name ?? "").replace(/\s+/g, " ").trim();
  const name = typed.length <= 40 && LOOKS_LIKE_A_NAME.test(typed) ? typed : "";
  return { text: name ? `Hi ${name},` : "Hi,", html: name ? `Hi ${escapeHtml(name)},` : "Hi," };
}

function layout(person: Person, lines: string[], code?: string): Pick<Mail, "text" | "html"> {
  const hi = greeting(person);
  const text = [hi.text, "", ...(code ? [lines[0], "", code, "", ...lines.slice(1)] : lines), "", "BriefReady"].join("\n");
  const paragraph = (line: string) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`;
  const body = code
    ? paragraph(lines[0]) +
      `<p style="margin:16px 0;font-size:32px;font-weight:bold;letter-spacing:8px;font-family:Consolas,Menlo,monospace">${escapeHtml(code)}</p>` +
      lines.slice(1).map(paragraph).join("")
    : lines.map(paragraph).join("");
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a;max-width:520px">` +
    `<p style="margin:0 0 12px">${hi.html}</p>${body}<p style="margin:16px 0 0;color:#555555">BriefReady</p></div>`;
  return { text, html };
}

const IGNORE = "If you didn't ask for this, ignore this email. Never share this code.";

/** Sent after sign up, or when someone logs in before confirming the email. */
export function confirmCodeMail(person: Person, code: string): Mail {
  return {
    to: person.email,
    subject: `${code} is your BriefReady code`,
    ...layout(person, ["Use this code to confirm your email for BriefReady. It works for 10 minutes.", IGNORE], code),
  };
}

/** Sent when someone asks to set a new password. */
export function resetCodeMail(person: Person, code: string): Mail {
  return {
    to: person.email,
    subject: `${code} is your BriefReady password code`,
    ...layout(person, ["Use this code to set a new password for BriefReady. It works for 10 minutes.", IGNORE], code),
  };
}

export function passwordChangedMail(person: Person): Mail {
  return {
    to: person.email,
    subject: "Your BriefReady password was changed",
    ...layout(person, [
      "The password of your BriefReady account was just changed. You were logged out on every device.",
      "If it was not you, use Forgot password on the Log in page to set a new one now.",
    ]),
  };
}

// ---- sending ----

let transport: { id: string; mailer: Transporter } | null = null;

function mailer(user: string, password: string): Transporter {
  const id = `${user}|${password}`;
  if (transport?.id !== id) {
    transport = {
      id,
      mailer: nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user, pass: password },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      }),
    };
  }
  return transport.mailer;
}

/** Never throws: it runs after the answer was sent, and a failed email must not become an error page. */
export async function sendEmail(mail: Mail, kind = "mail"): Promise<void> {
  const keys = gmail();
  if (!keys) {
    if (isDevelopment()) {
      console.info(`\n[email] to: ${mail.to}\n[email] subject: ${mail.subject}\n${mail.text}\n`);
    } else {
      console.warn("[email] Not sent: Gmail is not set.");
    }
    return;
  }
  try {
    const sent = await mailer(keys.user, keys.password).sendMail({ from: `BriefReady <${keys.user}>`, ...mail });
    // Counts only, never the address.
    console.info(`[email] ${kind}: accepted ${sent.accepted?.length ?? 0}, rejected ${sent.rejected?.length ?? 0}`);
  } catch (error) {
    // Only the short error code: the message can hold the address.
    const code = (error as { code?: unknown })?.code;
    console.error(`[email] ${kind}: failed${typeof code === "string" ? ` (${code})` : ""}`);
  }
}

/** For tests: forget the saved connection. */
export function resetEmail(): void {
  transport = null;
}
