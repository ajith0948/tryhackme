import { describe, expect, test } from "vitest";
import { quickScan } from "../../../src/engine/quick-scan";
import { findVague } from "../../../src/engine/vague";

const words = (text: string) => quickScan(text).vague.map((v) => v.word);

test("vague words are found whole, in any capitals", () => {
  expect(words("Build a MODERN site, ASAP")).toEqual(["MODERN", "ASAP"]);
  expect(words("modernise my simplest page")).toEqual([]);
  expect(words("as soon as possible please")).toEqual(["as soon as possible"]);
});

test("a hit keeps its place and says why", () => {
  const text = "Need it urgently, user-friendly, a few pages, low budget";
  const hits = findVague(text);
  expect(hits.map((h) => [h.word, h.decision, h.why])).toEqual([
    ["urgently", "deadline", "No exact date given."],
    ["user-friendly", "look", "People can picture this differently."],
    ["few", "size", "No exact number or list given."],
    ["low budget", "budget", "No exact amount given."],
  ]);
  for (const h of hits) expect(text.slice(h.start, h.end)).toBe(h.word);
});

test.each(["A fast food stall", "Coming soon page", "We are a dry clean shop", "a fast-food menu"])(
  "%s is not vague",
  (text) => {
    expect(words(text)).toEqual([]);
  },
);

test("an email address is not a vague word", () => {
  expect(words("Mail modern@simple.in")).toEqual([]);
});

describe("chats are spotted, filled-in forms are not", () => {
  test("WhatsApp exports", () => {
    const android = "12/12/26, 7:02 pm - Ravi: need a site\n12/12/26, 7:05 pm - Priya: Sure!";
    const ios = "\u200e[12/12/26, 7:02:10 PM] Ravi: need a site\n[12/12/26, 7:05:00 PM] Priya: Sure!";
    expect(quickScan(android).looksLikeThread).toBe(true);
    expect(quickScan(ios).looksLikeThread).toBe(true);
  });

  test("Name: text lines", () => {
    expect(quickScan("Ravi: need a site\nPriya: ok\nRavi: thanks").looksLikeThread).toBe(true);
    expect(quickScan("Name: Ravi\nEmail: a@b.co\nProject: website").looksLikeThread).toBe(false);
  });
});

test("greetings are not projects", () => {
  expect(quickScan("hi").looksLikeProject).toBe(false);
  expect(quickScan("hello there").looksLikeProject).toBe(false);
  expect(quickScan("Good morning! Thank you.").looksLikeProject).toBe(false);
  expect(quickScan("need logo").looksLikeProject).toBe(true);
});

test("review 1.7: a long s is read as s", () => {
  const hits = findVague("We need it ſoon");
  expect(hits.map((h) => [h.decision, h.why])).toEqual([["deadline", "No exact date given."]]);
  expect(quickScan("We need it ſoon").vague[0].why).toBe("No exact date given.");
});
