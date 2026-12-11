import { describe, expect, test } from "vitest";
import { BRIEF_FIELD_IDS, MAX_QUESTIONS, type ReviewResult } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";

const RESULTS: [string, ReviewResult][] = [
  ["vague", EXPECTED_VAGUE],
  ["bakery", EXPECTED_BAKERY],
];

describe.each(RESULTS)("expected result: %s", (_name, result) => {
  test("every quote is the client's exact words", () => {
    for (const { quote } of result.points) {
      if (quote) expect(result.original.slice(quote.start, quote.end)).toBe(quote.text);
    }
    for (const line of result.brief.flatMap((field) => field.lines)) {
      if (line.quote) expect(result.original).toContain(line.quote);
    }
  });

  test("only missing points have no quote", () => {
    for (const point of result.points) {
      expect(point.quote === null).toBe(point.label === "missing");
    }
  });

  test("the summary counts the points", () => {
    for (const label of ["confirmed", "unclear", "missing"] as const) {
      expect(result.points.filter((point) => point.label === label)).toHaveLength(result.summary[label]);
    }
  });

  test("brief fields are in order and questions are capped", () => {
    const order = result.brief.map((field) => BRIEF_FIELD_IDS.indexOf(field.id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(result.questions.length).toBeLessThanOrEqual(MAX_QUESTIONS);
  });

  test("ids are unique", () => {
    const ids = [
      ...result.points,
      ...result.brief.flatMap((field) => field.lines),
      ...result.checklist,
      ...result.questions,
      ...result.moreQuestions,
    ].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
