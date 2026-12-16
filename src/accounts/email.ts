/**
 * The four emails and the way they leave. Plain text plus a simple HTML copy.
 *
 * With Gmail set, they go out through nodemailer. On a laptop without Gmail, the email is printed in the terminal
 * so the link can be tried. In production without Gmail nothing is sent and nothing is printed: the links in an email
 * are keys to an account and must not end up in a log.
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

function layout(person: Person, lines: string[], button?: { label: string; url: string }): Pick<Mail, "text" | "html"> {
  const hi = greeting(person);
  const text = [hi.text, "", ...lines, ...(button ? ["", `${button.label}: ${button.url}`] : []), "", "BriefReady"].join("\n");
  const paragraphs = lines.map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join("");
  const link = button
    ? `<p style="margin:16px 0"><a href="${escapeHtml(button.url)}" style="background:#2d69df;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(button.label)}</a></p>` +
      `<p style="margin:0 0 12px;color:#555555;font-size:13px">If the button does not work, copy this address into your browser:<br>${escapeHtml(button.url)}</p>`
    : "";
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a;max-width:520px">` +
    `<p style="margin:0 0 12px">${hi.html}</p>${paragraphs}${link}<p style="margin:16px 0 0;color:#555555">BriefReady</p></div>`;
  return { text, html };
}

export function verificationMail(person: Person, url: string): Mail {
  return {
    to: person.email,
    subject: "Confirm your email for BriefReady",
    ...layout(
      person,
      [
        "Someone used this email to sign up for BriefReady. Open the link to finish signing up. It works for 1 hour.",
        "If it was not you, ignore this email. Nothing happens until the link is opened.",
      ],
      { label: "Confirm my email", url },
    ),
  };
}

export function resetMail(person: Person, url: string): Mail {
  return {
    to: person.email,
    subject: "Set a new BriefReady password",
    ...layout(
      person,
      [
        "Someone asked to set a new password for your BriefReady account. Open the link to choose one. It works for 30 minutes, and only once.",
        "If it was not you, ignore this email. Your password stays the same.",
      ],
      { label: "Set a new password", url },
    ),
  };
}

/** Sent to the owner when someone else tries to sign up with their email. */
export function triedToSignUpMail(person: Person): Mail {
  return {
    to: person.email,
    subject: "Someone tried to sign up with your email",
    ...layout(person, [
      "Someone tried to sign up for BriefReady with your email. No new account was made.",
      "If it was you, log in instead. If you forgot your password, use Forgot password on the Log in card. If it was not you, ignore this email.",
    ]),
  };
}

export function passwordChangedMail(person: Person): Mail {
  return {
    to: person.email,
    subject: "Your BriefReady password was changed",
    ...layout(person, [
      "The password of your BriefReady account was just changed. You were logged out on every device.",
      "If it was not you, use Forgot password on the Log in card to set a new one now.",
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
export async function sendEmail(mail: Mail): Promise<void> {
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
    await mailer(keys.user, keys.password).sendMail({ from: `BriefReady <${keys.user}>`, ...mail });
  } catch (error) {
    // Only the short error code: the message can hold the address.
    const code = (error as { code?: unknown })?.code;
    console.error(`[email] Could not send an email${typeof code === "string" ? ` (${code})` : ""}.`);
  }
}

/** For tests: forget the saved connection. */
export function resetEmail(): void {
  transport = null;
}
