/**
 * How good is the engine? npm run score
 * "npm run score -- --list" only prints the cases and their labels, for a person to check.
 * Another file of cases can be given: npm run score -- my-cases.json
 * The cases are made up, so printing them is fine. Never use a real client's message here.
 */
import { readFileSync } from "node:fs";
import { proposePoints } from "../src/engine/ai";
import { review } from "../src/engine/review";
import type { Point, ReviewResult } from "../src/contract";

interface Case {
  id: string;
  text: string;
  confirmed: string[];
  unclear: string[];
  missing: string[];
  vague: string[];
}

const BETWEEN_CASES_MS = 7_000; // the free limit is about 10 a minute
const AFTER_QUICK_MS = 30_000;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const percent = (part: number, whole: number) => (whole === 0 ? "none" : `${Math.round((part / whole) * 100)}% (${part}/${whole})`);

/** A quick check means the AI failed, which says nothing about the AI. Try once more. */
async function reviewed(text: string): Promise<ReviewResult> {
  const first = await review(text, proposePoints);
  if (first.mode === "full") return first;
  await wait(AFTER_QUICK_MS);
  return review(text, proposePoints);
}

function exactQuotes(result: ReviewResult): [exact: number, all: number] {
  const points = result.points.flatMap((p) => (p.quote ? [p.quote] : []));
  const exact = points.filter((q) => result.original.slice(q.start, q.end) === q.text).length;
  const lines = result.brief.flatMap((field) => field.lines).flatMap((line) => (line.quote ? [line.quote] : []));
  const found = lines.filter((quote) => result.original.includes(quote)).length;
  return [exact + found, points.length + lines.length];
}

function list(cases: Case[]) {
  for (const c of cases) {
    console.log(`\n${c.id}  ${JSON.stringify(c.text)}`);
    for (const key of ["confirmed", "unclear", "missing", "vague"] as const) {
      console.log(`     ${key.padEnd(9)} ${c[key].join(", ") || "-"}`);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--")) ?? "testset/cases.json";
  const cases = JSON.parse(readFileSync(file, "utf8")) as Case[];
  if (args.includes("--list")) return list(cases);

  const total = { exact: 0, quotes: 0, missing: 0, labelledMissing: 0, vague: 0, labelledVague: 0, confirmed: 0, check: 0, quick: 0 };

  for (const [i, c] of cases.entries()) {
    if (i > 0) await wait(BETWEEN_CASES_MS);
    const result = await reviewed(c.text);
    console.log(`\n${c.id}  ${JSON.stringify(c.text.slice(0, 90))}`);
    if (result.mode === "quick") {
      total.quick++;
      console.log("     QUICK CHECK: the AI did not answer, so this case is not counted.");
      continue;
    }

    const [exact, quotes] = exactQuotes(result);
    total.exact += exact;
    total.quotes += quotes;

    const confirmed = result.points.filter((p) => p.label === "confirmed");
    total.confirmed += confirmed.length;
    for (const p of confirmed) {
      const unexpected = !c.confirmed.includes(p.decision);
      if (unexpected) total.check++;
      const no = p.exclusion ? " (not wanted)" : "";
      console.log(`     Confirmed ${p.decision.padEnd(17)} ${p.title}${no}  "${p.quote?.text}"${unexpected ? "   <-- not in the labels, check" : ""}`);
    }

    const has = (label: Point["label"], decision: string) => result.points.some((p) => p.label === label && p.decision === decision);
    const notFound = c.missing.filter((d) => !has("missing", d));
    total.labelledMissing += c.missing.length;
    total.missing += c.missing.length - notFound.length;

    const unclearQuotes = result.points.flatMap((p) => (p.label === "unclear" && p.quote ? [p.quote.text.toLowerCase()] : []));
    const notFlagged = c.vague.filter((word) => !unclearQuotes.some((q) => q.includes(word.toLowerCase())));
    total.labelledVague += c.vague.length;
    total.vague += c.vague.length - notFlagged.length;

    if (notFound.length > 0) console.log(`     missing not found: ${notFound.join(", ")}`);
    if (notFlagged.length > 0) console.log(`     vague not flagged: ${notFlagged.join(", ")}`);
  }

  console.log("\n================");
  console.log(`Cases scored:                        ${cases.length - total.quick} of ${cases.length}`);
  console.log(`Quotes in the client's exact words:  ${percent(total.exact, total.quotes)}   target 100%`);
  console.log(`Confirmed points:                    ${total.confirmed}, of which ${total.check} to check by hand   target: 0 the client did not say`);
  console.log(`Labelled missing decisions found:    ${percent(total.missing, total.labelledMissing)}   target at least 70%`);
  console.log(`Labelled vague words flagged:        ${percent(total.vague, total.labelledVague)}   target at least 90%`);
}

void main();
