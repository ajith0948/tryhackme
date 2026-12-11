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

describe("review 1.0 and 1.2: abbreviations do not end a sentence", () => {
  test.each([
    ["We can't go above Rs. 5000. Need a site.", ["We can't go above Rs. 5000.", "Need a site."]],
    ["Launch on Jan. 20. Budget is Rs. 15000.", ["Launch on Jan. 20.", "Budget is Rs. 15000."]],
    ["Budget approx. 5000", ["Budget approx. 5000"]],
    ["Add a page for e.g. online ordering. Thanks", ["Add a page for e.g. online ordering.", "Thanks"]],
    ["Pages i.e. home and contact", ["Pages i.e. home and contact"]],
    ["Login, search etc. and payments. Thanks", ["Login, search etc. and payments.", "Thanks"]],
    // A capital letter after "etc." or a month still starts a new sentence.
    ["Need a logo etc. Thanks", ["Need a logo etc.", "Thanks"]],
    ["Launch on 20 Jan. Budget 20k.", ["Launch on 20 Jan.", "Budget 20k."]],
    ["Budget is 5000 Rs. Need it soon", ["Budget is 5000 Rs.", "Need it soon"]],
  ])("%j", (text, expected) => {
    expect(splitSentences(text).map((s) => s.text)).toEqual(expected);
  });
});

describe("review 1.1: a line that ends in a dangling word carries on", () => {
  test.each([
    ["We definitely do not\nneed online payment.", ["We definitely do not\nneed online payment."]],
    ["Maybe we will also want\r\nan online shop.", ["Maybe we will also want\r\nan online shop."]],
    ["Need online\nordering", ["Need online", "ordering"]],
    ["Need a site\nwith booking", ["Need a site", "with booking"]],
    ["Login - no\nBlog - yes", ["Login - no", "Blog - yes"]],
    ["We need no\n\nlogin", ["We need no", "login"]],
  ])("%j", (text, expected) => {
    const found = splitSentences(text);
    expect(found.map((s) => s.text)).toEqual(expected);
    for (const s of found) expect(text.slice(s.start, s.end)).toBe(s.text);
  });
});

describe("review 1.3: phone numbers with other separators", () => {
  test.each([
    "call 98765 43210",
    "call +91 98765 43210",
    "call +91 98765 43210",
    "call +91 (98765) 43210",
    "call 98765.43210",
    "call 98765–43210",
    "call 98765‑43210",
    "call 98765  43210",
  ])("%j is hidden", (text) => {
    expect(maskContacts(text)).toBe(text.replace(/\d/g, "x"));
  });

  test("a +91 number is exactly 10 digits after 91", () => {
    expect(maskContacts("My number is +91 9876543210 5 pages")).toBe("My number is +xx xxxxxxxxxx 5 pages");
  });

  test.each([
    "Budget 60000–80000",
    "Budget 75000 90000 rupees",
    "Rs 70000–85050",
    "Launch on 20.12.2026",
    "Budget 15.000",
    "Budget 15000-20000",
  ])("%j is left alone", (text) => {
    expect(maskContacts(text)).toBe(text);
  });
});

describe("review 1.4: every part of an email is hidden", () => {
  test.each([
    ["Mail josé@gmail.com now", "Mail xxxxx@xxxxx.xxx now"],
    ["mail राजु@x.com", "mail xxxx@x.xxx"],
    ["mail o'brien@x.com", "mail x'xxxxx@x.xxx"],
    ["mail o’brien@x.com", "mail x’xxxxx@x.xxx"],
  ])("%j", (text, expected) => {
    expect(maskContacts(text)).toBe(expected);
  });
});
