import { expect, test } from "vitest";
import { findQuote } from "../../../src/engine/quote";
import { splitSentences } from "../../../src/engine/text";

const TEXT = "Need a site with online ordering. I’ll send photos. Call me, then send photos.";
const find = (n: number, claimed: string) => findQuote(TEXT, splitSentences(TEXT), n, claimed)?.text ?? null;

test.each([
  [1, "online ordering", "online ordering"],
  [1, "Online  Ordering", "online ordering"], // capitals and spaces
  [2, "I'll send photos", "I’ll send photos"], // straight and curly quote marks
  [2, "online ordering", "online ordering"], // wrong sentence, but only one match
  [1, "send photos", null], // wrong sentence, and two matches
  [1, "home delivery", null], // invented
  [1, "order", null], // only part of a word
  [1, "", null],
])("sentence %i, %j gives %j", (n, claimed, expected) => {
  expect(find(n, claimed)).toBe(expected);
});

// Our own cases.

const quoteIn = (text: string, n: number, claimed: string) => findQuote(text, splitSentences(text), n, claimed);

test("the quote is always cut from the original message, at the right place", () => {
  const text = "Hi!  Need   a SITE with\tbooking. Thanks";
  const quote = quoteIn(text, 2, "need a site with booking");
  expect(quote).not.toBeNull();
  expect(quote!.text).toBe("Need   a SITE with\tbooking");
  expect(text.slice(quote!.start, quote!.end)).toBe(quote!.text);
});

test("the named sentence wins when the words appear in several sentences", () => {
  const quote = quoteIn(TEXT, 3, "send photos");
  expect(quote).toEqual({ text: "send photos", start: TEXT.lastIndexOf("send photos"), end: TEXT.length - 1 });
});

test("words inside other words are never a match", () => {
  expect(quoteIn("We start in May", 1, "art")).toBeNull();
  expect(quoteIn("Need booking", 1, "book")).toBeNull();
  expect(quoteIn("We don't need login", 1, "don")).toBeNull(); // part of "don't"
  expect(quoteIn("We don’t need login", 1, "don")).toBeNull(); // curly
  expect(quoteIn("Need a site", 1, "need a sit")).toBeNull();
});

test("curly marks in the claim match straight marks in the message", () => {
  expect(quoteIn("I'll send photos", 1, "I’ll send photos")?.text).toBe("I'll send photos");
  expect(quoteIn('Title "Sweet Crumbs" please', 1, "“Sweet Crumbs”")?.text).toBe('"Sweet Crumbs"');
});

test("a claim with only spaces is rejected", () => {
  expect(quoteIn("Need a site", 1, "   ")).toBeNull();
});

test("a sentence number that does not exist still finds a single match", () => {
  expect(quoteIn("Need a site with booking", 7, "booking")?.text).toBe("booking");
  expect(quoteIn("Need booking. More booking", 7, "booking")).toBeNull();
});

test("a claim that crosses the end of a sentence is rejected", () => {
  expect(quoteIn("Need a site. With booking", 1, "site. With booking")).toBeNull();
  expect(quoteIn("Need online\nordering", 1, "online ordering")).toBeNull();
});

test("words in a dropped sentence are never quoted", () => {
  // "🙏" is dropped, so nothing can be quoted from outside the numbered sentences.
  expect(quoteIn("Need a site\n🙏", 1, "🙏")).toBeNull();
});

test("Hindi and Tamil words keep their marks as part of the word", () => {
  const text = "मुझे वेबसाइट चाहिए";
  expect(quoteIn(text, 1, "वेबसाइट")?.text).toBe("वेबसाइट");
  expect(quoteIn(text, 1, "वेबसा")).toBeNull();
});

test("half of a number, a range or a date is never a match", () => {
  expect(quoteIn("Budget is 15,000", 1, "000")).toBeNull();
  expect(quoteIn("Budget is 15,000", 1, "15")).toBeNull();
  expect(quoteIn("Budget 15000-20000 rs", 1, "15000")).toBeNull();
  expect(quoteIn("budget 15k-20k", 1, "15k")).toBeNull();
  expect(quoteIn("budget 15k-20k", 1, "20k")).toBeNull();
  expect(quoteIn("budget 15k-20k", 1, "15k-20k")?.text).toBe("15k-20k");
  expect(quoteIn("Need it by 20/12", 1, "20")).toBeNull();
  expect(quoteIn("Need 5-6 pages", 1, "6 pages")).toBeNull();
  // A dash between letters is still a break: "commerce" is a word in "e-commerce".
  expect(quoteIn("An e-commerce site", 1, "commerce site")?.text).toBe("commerce site");
});

test("a claim that ends in punctuation still matches", () => {
  expect(quoteIn("Budget is 15,000. Thanks", 1, "15,000.")?.text).toBe("15,000.");
});

test("review 1.9: a claim with no letter or digit, or half a character, is rejected", () => {
  const text = "We need a website ❤️.";
  expect(quoteIn(text, 1, "️")).toBeNull();
  expect(quoteIn("Love it 😀 website", 1, "\ud83d")).toBeNull();
  expect(quoteIn("Love it 😀 website", 1, "\ude00 website")).toBeNull();
});
