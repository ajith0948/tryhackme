import { describe, expect, test, vi } from "vitest";
import { quickPoints } from "../../../src/engine/quick-review";
import { review } from "../../../src/engine/review";

const TEXT = "Need a modern website. Mail me at ravi@shop.in";
const REPLY = {
  points: [
    {
      sentence: 1, quote: "website", title: "Website", category: "deliverables",
      decision: "deliverable", label: "confirmed", exclusion: false,
    },
  ],
};

test("a good reply gives a full review", async () => {
  const result = await review(TEXT, async () => REPLY);
  expect(result.mode).toBe("full");
  expect(result.notice).toBeNull();
  expect(result.original).toBe(TEXT);
  expect(result.summary.confirmed).toBe(1);
  expect(result.receipt).toMatchObject({ proposed: 1, verified: 1 });
});

test("the AI never sees contact details", async () => {
  let seen = "";
  await review(TEXT, async (masked, sentences) => {
    seen = masked + JSON.stringify(sentences);
    return REPLY;
  });
  expect(seen).not.toContain("ravi@shop.in");
});

test.each([
  ["fails", async () => { throw new Error("quota"); }],
  ["fails at once", () => { throw new Error("no key"); }],
  ["returns nonsense", async () => ({ hello: 1 })],
  ["returns nothing", async () => null],
])("the quick check runs when the AI %s", async (_name, propose) => {
  const result = await review(TEXT, propose);
  expect(result.mode).toBe("quick");
  expect(result.notice).toContain("Quick check");
  expect(result.receipt).toBeNull();
  expect(result.summary.confirmed).toBe(0);
  expect(result.points.some((p) => p.quote?.text === "modern")).toBe(true);
});

test("the quick check runs when the AI never answers", async () => {
  vi.useFakeTimers();
  const pending = review(TEXT, () => new Promise(() => {}));
  await vi.advanceTimersByTimeAsync(41_000);
  expect((await pending).mode).toBe("quick");
  vi.useRealTimers();
});

test("a message with no project says so", async () => {
  const result = await review("How are you? Long time no see", async () => ({ points: [] }));
  expect(result.notice).toContain("could not find a project request");
});

test("no points from the AI is fine when there are vague words", async () => {
  const result = await review("Something modern please", async () => ({ points: [] }));
  expect(result.notice).toBeNull();
});

describe("quick check", () => {
  const found = (text: string) => quickPoints(text).map((p) => [p.decision, p.quote?.text, p.title]);

  test("quotes the earliest matching word and confirms nothing", () => {
    const text = "Need a website for online ordering, 5 pages, photos by me. Budget 20k, we have a domain.";
    expect(found(text)).toEqual([
      ["deliverable", "website", "What is being delivered"],
      ["purpose", "ordering", "What it must do"],
      ["size", "5 pages", "Which pages are needed"],
      ["content", "photos", "Who supplies the content"],
      ["budget", "Budget", "Budget"],
      ["hosting", "domain", "Domain and hosting"],
    ]);
    for (const point of quickPoints(text)) {
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("Mentioned, but the quick check cannot confirm it.");
      expect(text.slice(point.quote!.start, point.quote!.end)).toBe(point.quote!.text);
    }
  });

  test("a decision with a vague word is not matched again", () => {
    expect(found("A simple design, cheap price")).toEqual([
      ["look", "simple", "Look and feel"],
      ["budget", "cheap", "Budget"],
    ]);
  });

  test("a vague word keeps its own reason", () => {
    expect(quickPoints("modern")[0].reason).toBe("People can picture this differently.");
  });

  test("words inside an email address are not matched", () => {
    expect(found("Mail info@my-website.com")).toEqual([]);
  });

  test("money signs count", () => {
    expect(found("I can give ₹5000")).toEqual([["budget", "₹", "Budget"]]);
  });

  test("a general project asks how many", () => {
    expect(found("Make 3 designs for a poster")).toContainEqual(["size", "3 designs", "How many are needed"]);
  });
});
