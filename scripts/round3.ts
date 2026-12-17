/**
 * The Round 3 pass tests, with the real AI. npm run round3 -- replies   or   npm run round3 -- chats
 *
 * replies (improvement 1, testset/replies.json): a client message, then the client's reply, reviewed together as the
 *   app does. Passes when nothing is Confirmed from the reply without a quote from the reply, and at least 80% of the
 *   decisions the reply answers (labelled by hand in the file) are picked up as Confirmed with a quote from the reply.
 * chats (improvement 2, testset/chats.json): a whole pasted chat with the client named. Passes when nothing is
 *   Confirmed from the freelancer's lines: no Confirmed quote touches their words, and no decision that only the
 *   freelancer stated (and the client only "ok"-ed) is Confirmed.
 *
 * The cases are made up, so printing them is fine. Never use a real client's message here.
 */
import { readFileSync } from "node:fs";
import type { ReviewResult } from "../src/contract";
import { proposePoints } from "../src/engine/ai";
import { speakerViews } from "../src/engine/chat";
import { review, type ChatInput } from "../src/engine/review";

const BETWEEN_CASES_MS = 7_000; // the free limit is about 10 a minute
const AFTER_QUICK_MS = 30_000;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const percent = (part: number, whole: number) => (whole === 0 ? "none" : `${Math.round((part / whole) * 100)}% (${part}/${whole})`);

/** A quick check means the AI failed, which says nothing about the engine. Try once more. */
async function reviewed(text: string, chat?: ChatInput): Promise<ReviewResult> {
  const first = await review(text, proposePoints, chat);
  if (first.mode === "full") return first;
  await wait(AFTER_QUICK_MS);
  return review(text, proposePoints, chat);
}

interface ReplyCase {
  id: string;
  message: string;
  reply: string;
  answered: string[];
}

async function replies() {
  const cases = JSON.parse(readFileSync("testset/replies.json", "utf8")) as ReplyCase[];
  const total = { answered: 0, picked: 0, confirmedFromReply: 0, withoutQuote: 0, quick: 0 };
  for (const [i, c] of cases.entries()) {
    if (i > 0) await wait(BETWEEN_CASES_MS);
    const text = `${c.message}\n\n${c.reply}`;
    const from = c.message.length + 2;
    const result = await reviewed(text);
    console.log(`\n${c.id}  reply: ${JSON.stringify(c.reply)}`);
    if (result.mode === "quick") {
      total.quick++;
      console.log("     QUICK CHECK: the AI did not answer, so this case is not counted.");
      continue;
    }
    // Every Confirmed point needs a quote that is exactly the client's words. A decision first Confirmed by the reply
    // must be quoted from the reply.
    const confirmed = result.points.filter((p) => p.label === "confirmed");
    for (const p of confirmed) {
      const exact = p.quote !== null && result.original.slice(p.quote.start, p.quote.end) === p.quote.text;
      if (!exact) total.withoutQuote++;
      const inReply = p.quote !== null && p.quote.start >= from;
      if (inReply) total.confirmedFromReply++;
      console.log(`     Confirmed ${p.decision.padEnd(17)} "${p.quote?.text}"${inReply ? "  (reply)" : ""}${exact ? "" : "   <-- NO EXACT QUOTE"}`);
    }
    for (const d of c.answered) {
      total.answered++;
      const hit = confirmed.some((p) => p.decision === d && p.quote !== null && p.quote.start >= from);
      if (hit) total.picked++;
      else console.log(`     MISSED    ${d}`);
    }
  }
  console.log("\n--- Improvement 1: proof chain ---");
  console.log(`Cases counted: ${cases.length - total.quick} of ${cases.length}`);
  console.log(`Confirmed points from the reply: ${total.confirmedFromReply}`);
  console.log(`Confirmed without an exact quote: ${total.withoutQuote}`);
  console.log(`Answered decisions picked up: ${percent(total.picked, total.answered)}`);
  const pass = total.withoutQuote === 0 && total.answered > 0 && total.picked / total.answered >= 0.8;
  console.log(pass ? "PASS" : "NOT YET");
}

interface ChatCase {
  id: string;
  client: string;
  mustNot: string[];
  text: string;
}

async function chats() {
  const cases = JSON.parse(readFileSync("testset/chats.json", "utf8")) as ChatCase[];
  const total = { confirmed: 0, touchesFreelancer: 0, mustNot: 0, mustNotConfirmed: 0, proposals: 0, quick: 0, notChat: 0 };
  for (const [i, c] of cases.entries()) {
    if (i > 0) await wait(BETWEEN_CASES_MS);
    const result = await reviewed(c.text, { client: c.client });
    console.log(`\n${c.id}  client: ${c.client}`);
    if (!result.chat) {
      total.notChat++;
      console.log("     NOT READ AS A CHAT");
      continue;
    }
    if (result.mode === "quick") {
      total.quick++;
      console.log("     QUICK CHECK: the AI did not answer, so this case is not counted.");
      continue;
    }
    const others = speakerViews(c.text, c.client)!.others;
    const confirmed = result.points.filter((p) => p.label === "confirmed");
    total.confirmed += confirmed.length;
    for (const p of confirmed) {
      const touches = p.quote !== null && /\S/.test(others.slice(p.quote.start, p.quote.end));
      if (touches) total.touchesFreelancer++;
      console.log(`     Confirmed ${p.decision.padEnd(17)} "${p.quote?.text}"${touches ? "   <-- FREELANCER'S WORDS" : ""}`);
    }
    for (const p of result.proposals ?? []) {
      total.proposals++;
      console.log(`     Proposed  ${p.decision.padEnd(17)} "${p.quote.text}"${p.settled ? "  (settled by the client)" : ""}`);
    }
    for (const d of c.mustNot) {
      total.mustNot++;
      if (confirmed.some((p) => p.decision === d)) {
        total.mustNotConfirmed++;
        console.log(`     WRONGLY CONFIRMED ${d}`);
      }
    }
    for (const r of result.receipt?.rejected ?? []) console.log(`     Refused   "${r.quote}": ${r.reason}`);
  }
  console.log("\n--- Improvement 2: only the client confirms ---");
  console.log(`Chats counted: ${cases.length - total.quick - total.notChat} of ${cases.length}`);
  console.log(`Confirmed points: ${total.confirmed}, of which quote the freelancer: ${total.touchesFreelancer}`);
  console.log(`Freelancer-only decisions wrongly Confirmed: ${total.mustNotConfirmed} of ${total.mustNot}`);
  console.log(`Freelancer suggestions shown as "You proposed": ${total.proposals}`);
  console.log(total.touchesFreelancer === 0 && total.mustNotConfirmed === 0 && total.notChat === 0 ? "PASS" : "NOT YET");
}

const which = process.argv[2];
if (which === "replies") void replies();
else if (which === "chats") void chats();
else console.log("Say which: npm run round3 -- replies   or   npm run round3 -- chats");
