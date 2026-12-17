/** Round 3 improvement 2: a pasted chat, where only the client's words can confirm anything. */
import { describe, expect, test } from "vitest";
import { parseChat, speakerViews } from "../../../src/engine/chat";
import { isBareAgreement } from "../../../src/engine/check";
import { quickScan } from "../../../src/engine/quick-scan";
import { review, FREELANCER_FROM } from "../../../src/engine/review";
import type { Sentence } from "../../../src/engine/text";

const EXPORT = [
  "12/12/26, 7:02 pm - Meena Bakes: Hi, I need a website for my bakery",
  "12/12/26, 7:03 pm - Ravi: Sure! Shall I do 5 pages for 20,000 rupees?",
  "12/12/26, 7:05 pm - Meena Bakes: ok",
  "12/12/26, 7:06 pm - Meena Bakes: I'll send the photos",
  "and the logo too",
].join("\n");

const NAMED = ["Client: I need a logo for my shop", "Me: I can do it by Friday", "Client: ok", "Me: Great"].join("\n");

describe("parseChat", () => {
  test("reads a WhatsApp export, with a message that runs over two lines", () => {
    const chat = parseChat(EXPORT)!;
    expect(chat.speakers).toEqual(["Meena Bakes", "Ravi"]);
    expect(chat.messages).toHaveLength(4);
    const last = chat.messages[3];
    expect(EXPORT.slice(last.contentStart, last.end)).toBe("I'll send the photos\nand the logo too");
  });

  test("reads the bracket export style", () => {
    const text = "[12/12/26, 7:02:10 PM] Asha: need a poster\n[12/12/26, 7:03:00 PM] Dev: ok, A3?";
    expect(parseChat(text)?.speakers).toEqual(["Asha", "Dev"]);
  });

  test('reads plain "Name: message" lines when a name is used twice', () => {
    expect(parseChat(NAMED)?.speakers).toEqual(["Client", "Me"]);
  });

  test("a plain message is not a chat", () => {
    expect(parseChat("Need a website. Budget: 20k. Deadline: Friday.")).toBeNull();
  });

  test("in an export, a 'Name:' line inside a message is part of that message", () => {
    const text = `${EXPORT}\nBudget: 20k`;
    expect(parseChat(text)?.speakers).toEqual(["Meena Bakes", "Ravi"]);
  });
});

describe("speakerViews", () => {
  test("keeps each side's words in place and blanks the rest, names and times included", () => {
    const views = speakerViews(EXPORT, "meena bakes")!;
    expect(views.client).toBe("Meena Bakes");
    expect(views.client_).toHaveLength(EXPORT.length);
    expect(views.others).toHaveLength(EXPORT.length);
    expect(views.client_).toContain("I need a website for my bakery");
    expect(views.client_).not.toContain("5 pages");
    expect(views.client_).not.toContain("Meena Bakes:");
    expect(views.others).toContain("Shall I do 5 pages for 20,000 rupees?");
    expect(views.others).not.toContain("bakery");
    expect(views.client_.split("\n")).toHaveLength(EXPORT.split("\n").length);
  });

  test("text after the chat (a reply pasted later) is the client's", () => {
    const text = `${EXPORT}\n\nBudget is 25,000`;
    const views = speakerViews(text, "Meena Bakes", EXPORT.length)!;
    expect(views.client_.endsWith("Budget is 25,000")).toBe(true);
  });

  test("null when the client is not one of the names, or it is not a chat", () => {
    expect(speakerViews(EXPORT, "Someone")).toBeNull();
    expect(speakerViews("Need a website.", "Me")).toBeNull();
  });
});

describe("bare agreement", () => {
  test.each(["ok", "OK.", "yes sure", "theek hai", "sari", "haan ji", "sounds good", "👍"])("%s is bare", (quote) => {
    expect(isBareAgreement(quote)).toBe(true);
  });
  test.each(["ok, 5 pages", "yes, by Friday", "20,000 is fine"])("%s says what was agreed", (quote) => {
    expect(isBareAgreement(quote)).toBe(false);
  });
});

test("the paste box gets the names of a chat", () => {
  expect(quickScan(EXPORT).speakers).toEqual(["Meena Bakes", "Ravi"]);
  expect(quickScan("Need a website").speakers).toEqual([]);
});

describe("a chat review", () => {
  const n = (sentences: Sentence[], words: string) => sentences.find((s) => s.text.includes(words))!.n;

  test("the AI sees the freelancer's sentences marked and numbered apart", async () => {
    let seen: Sentence[] = [];
    await review(EXPORT, async (_masked, sentences) => {
      seen = sentences;
      return { points: [] };
    }, { client: "Meena Bakes" });
    const freelancer = seen.filter((s) => s.by === "freelancer");
    expect(freelancer.map((s) => s.text).join(" ")).toContain("5 pages");
    expect(freelancer.every((s) => s.n > FREELANCER_FROM)).toBe(true);
    expect(seen.filter((s) => !s.by).some((s) => s.text.includes("Ravi"))).toBe(false);
  });

  test("the freelancer's words become 'You proposed', a bare ok confirms nothing, and the question says what was suggested", async () => {
    const result = await review(
      EXPORT,
      async (_masked, sentences) => ({
        points: [
          { sentence: n(sentences, "bakery"), quote: "website", title: "Website", category: "deliverables", decision: "deliverable", label: "confirmed", exclusion: false },
          { sentence: n(sentences, "5 pages"), quote: "5 pages", title: "5 pages", category: "deliverables", decision: "size", label: "confirmed", exclusion: false },
          { sentence: n(sentences, "5 pages"), quote: "20,000 rupees", title: "20,000 rupees", category: "constraints", decision: "budget", label: "confirmed", exclusion: false },
          // The AI wrongly says the client's "ok" confirms the budget.
          { sentence: n(sentences, "ok"), quote: "ok", title: "20,000 rupees", category: "constraints", decision: "budget", label: "confirmed", exclusion: false },
          // The AI wrongly gives the freelancer's words a client sentence number.
          { sentence: 1, quote: "5 pages", title: "5 pages", category: "deliverables", decision: "size", label: "confirmed", exclusion: false },
        ],
      }),
      { client: "Meena Bakes" },
    );
    const confirmed = result.points.filter((p) => p.label === "confirmed");
    expect(confirmed.map((p) => p.decision)).toEqual(["deliverable"]);
    for (const p of result.points) {
      if (p.quote) expect(result.original.slice(p.quote.start, p.quote.end)).toBe(p.quote.text);
    }
    expect(result.chat).toEqual({ client: "Meena Bakes", speakers: ["Meena Bakes", "Ravi"] });
    expect(result.proposals?.map((p) => [p.decision, p.quote.text, p.settled])).toEqual([
      ["size", "5 pages", false],
      ["budget", "20,000 rupees", false],
    ]);
    const reasons = result.receipt!.rejected.map((r) => r.reason);
    expect(reasons).toContain("A bare 'ok' doesn't say what was agreed.");
    expect(reasons.some((r) => r.startsWith("These are your words"))).toBe(true);
    const all = [...result.questions, ...result.moreQuestions].map((q) => q.text);
    expect(all.some((q) => q.startsWith('I suggested "5 pages".'))).toBe(true);
    expect(all.some((q) => q.startsWith('I suggested "20,000 rupees".'))).toBe(true);
  });

  test("a client's own words settle the freelancer's suggestion", async () => {
    const text = `${EXPORT}\n\nYes, 20,000 rupees is fine`;
    const result = await review(
      text,
      async (_masked, sentences) => ({
        points: [
          { sentence: n(sentences, "5 pages"), quote: "20,000 rupees", title: "20,000 rupees", category: "constraints", decision: "budget", label: "confirmed", exclusion: false },
          { sentence: n(sentences, "is fine"), quote: "20,000 rupees", title: "20,000 rupees", category: "constraints", decision: "budget", label: "confirmed", exclusion: false },
        ],
      }),
      { client: "Meena Bakes", chatEnd: EXPORT.length },
    );
    const budget = result.points.find((p) => p.decision === "budget" && p.label === "confirmed")!;
    expect(budget.quote!.start).toBeGreaterThan(EXPORT.length);
    expect(result.proposals?.find((p) => p.decision === "budget")?.settled).toBe(true);
  });

  test("when the AI is down, the quick check still reads only the client's words", async () => {
    const result = await review(EXPORT, async () => { throw new Error("down"); }, { client: "Meena Bakes" });
    expect(result.mode).toBe("quick");
    expect(result.points.some((p) => p.quote?.text.includes("pages"))).toBe(false);
    expect(result.proposals).toEqual([]);
  });

  test("an unknown client name falls back to a plain review", async () => {
    const result = await review(EXPORT, async () => ({ points: [] }), { client: "Nobody" });
    expect(result.chat).toBeUndefined();
  });
});

test("a Missing decision only the freelancer talked about says so", async () => {
  const result = await review(
    EXPORT,
    async (_masked, sentences) => ({
      points: [
        { sentence: sentences.find((s) => s.text.includes("5 pages"))!.n, quote: "5 pages", title: "5 pages", category: "deliverables", decision: "size", label: "confirmed", exclusion: false },
      ],
    }),
    { client: "Meena Bakes" },
  );
  expect(result.points.find((p) => p.decision === "size")?.reason).toBe("Only you mentioned this. The client has not confirmed it.");
});
