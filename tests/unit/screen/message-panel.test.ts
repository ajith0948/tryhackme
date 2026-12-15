import { describe, expect, test } from "vitest";
import { scrollToReply, splitByTurn } from "@/components/message-panel";
import type { Point } from "@/contract";
import { EXPECTED_VAGUE } from "@/contract/expected";
import { conversationText, turnStarts } from "@/lib/chats";
import { buildSegments } from "@/lib/highlight";

/** A point quoting `text`, found in `original` from `from` on. */
function quoting(id: string, original: string, text: string, from = 0): Point {
  const start = original.indexOf(text, from);
  if (start < 0) throw new Error(`Not in the text: ${text}`);
  return { ...EXPECTED_VAGUE.points[0], id, label: "confirmed", quote: { text, start, end: start + text.length } };
}

type Turns = ReturnType<typeof splitByTurn>;
/** Each message's text, as the screen shows it. */
const texts = (turns: Turns) => turns.map((pieces) => pieces.map((piece) => piece.segment.text).join(""));
/** Each message's highlighted points, by id. */
const highlights = (turns: Turns) => turns.map((pieces) => pieces.flatMap((piece) => (piece.segment.point ? [piece.segment.point.id] : [])));

describe("splitByTurn", () => {
  const turns = ["Need a website for my bakery.", "Budget is 30,000 rupees.", "Done by 20 October please."];
  const original = conversationText(turns);
  const starts = turnStarts(turns);

  test("plain text becomes one list per message, without the blank lines between them", () => {
    expect(texts(splitByTurn(buildSegments(original, []), starts))).toEqual(turns);
  });

  test("each highlight shows in its own message, once", () => {
    const points = [quoting("a", original, "website"), quoting("b", original, "30,000 rupees"), quoting("c", original, "20 October")];
    const split = splitByTurn(buildSegments(original, points), starts);
    expect(texts(split)).toEqual(turns);
    expect(highlights(split)).toEqual([["a"], ["b"], ["c"]]);
  });

  test("a highlight crossing into the next message stays whole in the message where it starts", () => {
    const split = splitByTurn(buildSegments(original, [quoting("x", original, "bakery.\n\nBudget")]), starts);
    expect(highlights(split)).toEqual([["x"], [], []]);
    expect(split[0].at(-1)?.segment.text).toBe("bakery.\n\nBudget");
    // The reply goes on after the highlight: nothing is shown twice.
    expect(texts(split)[1]).toBe("is 30,000 rupees.");
    expect(texts(split).join("").match(/Budget/g)).toHaveLength(1);
  });

  test("a highlight at the very start of a reply belongs to the reply", () => {
    const point = quoting("r1", original, "Budget is 30,000 rupees", starts[1]);
    expect(point.quote?.start).toBe(starts[1]);
    const split = splitByTurn(buildSegments(original, [point]), starts);
    expect(highlights(split)).toEqual([[], ["r1"], []]);
    expect(split[1][0].segment.point?.id).toBe("r1");
    expect(texts(split)).toEqual(turns);
  });

  test("one message: everything in one list", () => {
    expect(texts(splitByTurn(buildSegments("Hello there", []), [0]))).toEqual(["Hello there"]);
  });

  test("every piece has its own key", () => {
    const points = [quoting("a", original, "website"), quoting("b", original, "30,000 rupees")];
    const keys = splitByTurn(buildSegments(original, points), starts).flat().map((piece) => piece.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("scrollToReply", () => {
  test("a reply below the visible part: scroll to it, leaving a little earlier text above", () => {
    expect(scrollToReply(547, 395)).toBe(499);
  });

  test("a reply whose start is already in view: stay at the top", () => {
    expect(scrollToReply(0, 395)).toBeNull();
    expect(scrollToReply(200, 395)).toBeNull();
  });

  test("a reply that starts above or at the very bottom edge: scroll", () => {
    expect(scrollToReply(-20, 395)).toBe(-68);
    expect(scrollToReply(340, 395)).toBe(292);
  });

  test("a hidden box has no height, so it does not scroll (it is measured when shown)", () => {
    expect(scrollToReply(0, 0)).toBeNull();
    expect(scrollToReply(547, 0)).toBeNull();
  });
});
