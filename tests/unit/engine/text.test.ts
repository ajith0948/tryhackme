import { describe, expect, test } from "vitest";
import { maskContacts, splitSentences } from "../../../src/engine/text";

test("sentences keep their exact place", () => {
  const text = "Hi! Need a site.\nBudget is 15.000, ok?";
  const found = splitSentences(text);
  expect(found.map((s) => s.text)).toEqual(["Hi!", "Need a site.", "Budget is 15.000, ok?"]);
  for (const s of found) expect(text.slice(s.start, s.end)).toBe(s.text);
});

test("a sentence with no letters or digits is dropped", () => {
  expect(splitSentences("Need a site ASAP!!! 🙏").map((s) => s.text)).toEqual(["Need a site ASAP!!!"]);
});

test("sentences are numbered from 1, with no gaps for dropped ones", () => {
  expect(splitSentences("🙏\r\n  Need a site  \r\n\r\n...\nThanks").map((s) => [s.n, s.text])).toEqual([
    [1, "Need a site"],
    [2, "Thanks"],
  ]);
});

test("contacts are hidden and the length stays the same", () => {
  const text = "Mail ravi@shop.in or call +91 98765 43210 by 20 Jan, budget 15,000";
  const masked = maskContacts(text);
  expect(masked).toHaveLength(text.length);
  expect(masked).not.toContain("ravi@shop.in");
  expect(masked).not.toContain("98765");
  expect(masked).toContain("by 20 Jan, budget 15,000");
});

test("prices and dates are not mistaken for phone numbers", () => {
  const text = "Budget 15000-20000, or 60000-80000, by 20-12-2026";
  expect(maskContacts(text)).toBe(text);
});

describe("phone numbers", () => {
  test.each([
    ["9876543210", "xxxxxxxxxx"],
    ["09876543210", "xxxxxxxxxxx"],
    ["919876543210", "xxxxxxxxxxxx"],
    ["98765-43210", "xxxxx-xxxxx"],
    ["+1 415 555 0100", "+x xxx xxx xxxx"],
    ["ravi.k+web@my-shop.co.in.", "xxxx.x+xxx@xx-xxxx.xx.xx."],
  ])("%s is hidden", (text, expected) => {
    expect(maskContacts(text)).toBe(expected);
  });

  test.each([
    "Rs 70000-85050",
    "70050-85050 rupees",
    "₹70050-85050",
    "Order id 1234567890",
    "Budget 150000",
  ])("%s is left alone", (text) => {
    expect(maskContacts(text)).toBe(text);
  });
});
