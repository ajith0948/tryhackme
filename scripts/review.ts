/** Try the engine from the terminal: npm run review -- "Build a modern website quickly" */
import { proposePoints } from "../src/engine/ai";
import { review, type ProposePoints } from "../src/engine/review";

/** Says why the AI call failed. A SyntaxError may quote the reply, so its message is left out. */
const explained: ProposePoints = async (maskedText, sentences) => {
  try {
    return await proposePoints(maskedText, sentences);
  } catch (error) {
    const { name, message } = error as Error;
    console.error(`AI call failed: ${name}${name === "SyntaxError" ? "" : ` ${message.slice(0, 200)}`}`);
    throw error;
  }
};

async function main() {
  const text = process.argv.slice(2).join(" ").trim();
  if (!text) {
    console.log('Usage: npm run review -- "paste the client message here"');
    return;
  }

  const result = await review(text, explained);
  const { confirmed, unclear, missing } = result.summary;
  console.log(`\nMode: ${result.mode} · ${result.projectType}`);
  if (result.notice) console.log(result.notice);
  console.log(`Confirmed ${confirmed}, Unclear ${unclear}, Missing ${missing}\n`);

  for (const point of result.points) {
    const quote = point.quote ? ` "${point.quote.text}"` : "";
    const no = point.exclusion ? " (not wanted)" : "";
    console.log(`  ${point.label.padEnd(9)} ${point.decision.padEnd(17)} ${point.title}${no}${quote}`);
  }

  if (result.receipt) {
    const { proposed, verified, rejected, downgraded } = result.receipt;
    console.log(`\nChecked by code: AI proposed ${proposed}, ${verified} verified, ${rejected.length} rejected.`);
    for (const item of rejected) console.log(`  rejected   ${item.title}: "${item.quote ?? ""}" (${item.reason})`);
    for (const item of downgraded) console.log(`  downgraded ${item.title}: "${item.quote ?? ""}" (${item.reason})`);
  }

  console.log("\nQuestions:");
  for (const question of [...result.questions, ...result.moreQuestions]) console.log(`  ${question.id} ${question.text}`);
}

void main();
