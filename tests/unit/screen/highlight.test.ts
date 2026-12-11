import { describe, expect, test } from "vitest";
import type { Point } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { buildSegments, exclusionPrefix } from "@/lib/highlight";

describe("buildSegments", () => {
  test.each([
    ["vague", EXPECTED_VAGUE],
    ["bakery", EXPECTED_BAKERY],
  ])("%s: no text is lost", (_name, result) => {
    const segments = buildSegments(result.original, result.points);
    expect(segments.map((s) => s.text).join("")).toBe(result.original);
    expect(segments.filter((s) => s.point)).toHaveLength(result.summary.confirmed + result.summary.unclear);
  });

  test("each highlight shows exactly the client's quote", () => {
    for (const segment of buildSegments(EXPECTED_BAKERY.original, EXPECTED_BAKERY.points)) {
      if (segment.point) expect(segment.text).toBe(segment.point.quote?.text);
    }
  });

  test("overlapping quotes never repeat text", () => {
    const at = (id: string, start: number, end: number): Point => ({
      ...EXPECTED_VAGUE.points[0],
      id,
      quote: { text: "abcdef".slice(start, end), start, end },
    });
    const segments = buildSegments("abcdef", [at("late", 2, 5), at("first", 1, 4)]);
    expect(segments.map((s) => [s.text, s.point?.id ?? null])).toEqual([
      ["a", null],
      ["bcd", "first"],
      ["ef", null],
    ]);
  });

  test("when two quotes start together, the longer one wins", () => {
    const at = (id: string, end: number): Point => ({
      ...EXPECTED_VAGUE.points[0],
      id,
      quote: { text: "abcdef".slice(0, end), start: 0, end },
    });
    const segments = buildSegments("abcdef", [at("short", 2), at("long", 4)]);
    expect(segments.map((s) => [s.text, s.point?.id ?? null])).toEqual([
      ["abcd", "long"],
      ["ef", null],
    ]);
  });

  test("missing points and empty or out-of-range quotes are ignored", () => {
    const odd = (id: string, start: number, end: number): Point => ({
      ...EXPECTED_VAGUE.points[0],
      id,
      quote: { text: "?", start, end },
    });
    const missing = EXPECTED_VAGUE.points.find((p) => p.label === "missing")!;
    const segments = buildSegments("abcdef", [missing, odd("empty", 2, 2), odd("outside", 4, 99)]);
    expect(segments).toEqual([{ text: "abcdef", point: null }]);
  });

  test("a message with no points is one plain piece", () => {
    expect(buildSegments("hello", [])).toEqual([{ text: "hello", point: null }]);
    expect(buildSegments("", [])).toEqual([]);
  });
});

describe("exclusionPrefix", () => {
  const point = (title: string, exclusion: boolean): Point => ({ ...EXPECTED_VAGUE.points[0], title, exclusion });

  test("adds 'Not wanted:' to an exclusion that does not already say no", () => {
    expect(exclusionPrefix(point("Login", true))).toBe("Not wanted: ");
    expect(exclusionPrefix(point("Nothing fancy", true))).toBe("Not wanted: ");
  });

  test.each(["No login needed", "not a blog", "Don't build a shop", "Don’t build a shop", "Without a logo"])(
    "leaves %s alone",
    (title) => {
      expect(exclusionPrefix(point(title, true))).toBe("");
    },
  );

  test("does nothing for a normal point", () => {
    expect(exclusionPrefix(point("Login", false))).toBe("");
  });
});
