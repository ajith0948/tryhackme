import { describe, expect, test } from "vitest";
import type { DecisionId, Point, ReviewResult } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { buildResult, guessProjectType } from "../../../src/engine/outputs";

test.each([["vague", EXPECTED_VAGUE], ["bakery", EXPECTED_BAKERY]])("%s matches exactly", (_name, expected) => {
  const points = expected.points.filter((p) => p.label !== "missing").reverse().map((p) => ({ ...p, id: "" }));
  const { original, mode, notice, receipt } = expected;
  expect(buildResult({ original, mode, notice, receipt, points })).toEqual(expected);
});

test("a message with nothing in it still gives questions", () => {
  const result = buildResult({ original: "please help me", mode: "full", notice: null, receipt: null, points: [] });
  expect(result.projectType).toBe("general");
  expect(result.summary).toEqual({ confirmed: 0, unclear: 0, missing: 8 });
  expect(result.questions).toHaveLength(7);
  expect(result.checklist).toEqual([]);
});

type Made = [words: string, decision: DecisionId, over?: Partial<Point>];

/** A result built from points whose quotes are found in the message. */
function build(original: string, made: Made[], mode: "full" | "quick" = "full"): ReviewResult {
  const points = made.map(([words, decision, over]): Point => {
    const start = original.indexOf(words);
    if (start < 0) throw new Error(`test is wrong: "${words}" is not in "${original}"`);
    return {
      id: "",
      label: "confirmed",
      category: decision === "deliverable" ? "deliverables" : "features",
      decision,
      title: words.charAt(0).toUpperCase() + words.slice(1),
      reason: "Stated in the client's own words.",
      quote: { text: words, start, end: start + words.length },
      exclusion: false,
      ...over,
    };
  });
  return buildResult({ original, mode, notice: null, receipt: null, points });
}

const unclear: Partial<Point> = { label: "unclear" };

const asked = (r: ReviewResult) => [...r.questions, ...r.moreQuestions];
const askedAbout = (r: ReviewResult) => asked(r).flatMap((q) => q.decisions);
const textOf = (r: ReviewResult) => asked(r).map((q) => q.text).join("\n");
const lines = (r: ReviewResult, field: string) => r.brief.find((f) => f.id === field)?.lines.map((l) => l.text) ?? [];
const missing = (r: ReviewResult) => r.points.filter((p) => p.label === "missing").map((p) => p.decision);

test("a Confirmed exclusion goes to Not included and adds no login question", () => {
  const r = build("No login needed", [["No login needed", "purpose", { exclusion: true, title: "Login" }]]);
  expect(lines(r, "exclusions")).toEqual(["Login"]);
  expect(askedAbout(r)).not.toContain("login-who");
  expect(askedAbout(r)).toContain("purpose");
  expect(r.checklist).toEqual([]);
});

test("an Unclear blog is asked about even when another feature is Confirmed", () => {
  const r = build("Need a gallery. Maybe a blog", [
    ["gallery", "purpose"],
    ["blog", "purpose", unclear],
  ]);
  expect(textOf(r)).toContain('You said "blog". Should that be part of this project: yes, no, or later?');
  expect(lines(r, "purpose")).toEqual(["Gallery", 'To be confirmed. The client said "blog".']);
});

test("a book shop does not mean selling or booking online", () => {
  const r = build("Need a website for my book shop", [["website for my book shop", "deliverable"]]);
  expect(askedAbout(r).filter((d) => d.startsWith("ordering") || d.startsWith("booking"))).toEqual([]);
});

test("no online payment leaves only delivery or pickup to ask", () => {
  const r = build("Need online ordering, no online payment", [
    ["online ordering", "purpose"],
    ["no online payment", "purpose", { exclusion: true, title: "Online payment" }],
  ]);
  const delivery = asked(r).find((q) => q.decisions.includes("ordering-delivery"));
  expect(delivery).toMatchObject({
    text: "For online ordering, will you deliver, offer pickup, or both?",
    decisions: ["ordering-delivery"],
  });
  expect(askedAbout(r)).not.toContain("ordering-payment");
  expect(missing(r)).not.toContain("ordering-payment");
  expect(r.checklist.map((c) => c.text)).toEqual(["Online ordering (delivery or pickup to be confirmed)"]);
});

test("no delivery leaves only payment to ask", () => {
  const r = build("Need online ordering, no delivery", [
    ["online ordering", "purpose"],
    ["no delivery", "purpose", { exclusion: true, title: "Delivery" }],
  ]);
  expect(asked(r).find((q) => q.decisions.includes("ordering-payment"))?.text).toBe(
    "For online ordering, should customers pay online, pay when they get the order, or something else?",
  );
  expect(askedAbout(r)).not.toContain("ordering-delivery");
});

test("no brief field is empty", () => {
  for (const r of [build("please help me", []), build("Need a logo", [["logo", "deliverable"]])]) {
    for (const field of r.brief) expect(field.lines.length).toBeGreaterThan(0);
  }
});

test("a logo job with the website refused is not a website", () => {
  const r = build("Need a logo. No website.", [
    ["logo", "deliverable"],
    ["No website", "deliverable", { exclusion: true, title: "Website" }],
  ]);
  expect(r.projectType).toBe("general");
  expect(textOf(r)).not.toMatch(/pages|hosting|supply|provide/i);
  expect(askedAbout(r)).not.toContain("content");
  expect(asked(r).find((q) => q.decisions[0] === "purpose")?.text).toBe("Where will the logo be used?");
  expect(asked(r).find((q) => q.decisions[0] === "size")?.text).toBe("How many logo options or files do you need?");
});

describe("project type", () => {
  test.each([
    ["Need a web site", "website"],
    ["A landing page please", "website"],
    ["Make me an online store", "website"],
    ["Need an app", "general"],
    ["A parasite poster", "general"],
  ])("%s is %s", (text, type) => {
    expect(guessProjectType(text, [])).toBe(type);
  });

  test("a deliverable point decides, not the rest of the message", () => {
    const r = build("Need an app like your website", [["app", "deliverable"]]);
    expect(r.projectType).toBe("general");
  });
});

describe("follow-ups", () => {
  test("booking and login ask their own questions and mark the checklist", () => {
    const r = build("Website with bookings and login", [
      ["Website", "deliverable"],
      ["bookings", "purpose"],
      ["login", "purpose"],
    ]);
    expect(askedAbout(r)).toEqual(expect.arrayContaining(["booking-payment", "booking-timetable", "login-who"]));
    expect(r.checklist.map((c) => c.text)).toEqual([
      "Website (pages to be confirmed)",
      "Bookings (payment to be confirmed)",
      "Login (who can sign up to be confirmed)",
    ]);
  });

  test("one bracket holds the size and the follow-ups", () => {
    const r = build("An online store app", [["online store", "deliverable"]]);
    expect(r.checklist[0].text).toBe("Online store (pages, payment and delivery or pickup to be confirmed)");
  });

  test("in order to is not an order", () => {
    const r = build("A page in order to show work", [["in order to show work", "purpose"]]);
    expect(askedAbout(r)).not.toContain("ordering-payment");
  });

  test("a blog asks who writes it", () => {
    const r = build("A website with a blog", [["blog", "purpose"]]);
    expect(askedAbout(r)).toContain("blog-who");
  });
});

describe("content", () => {
  test("text and photos named, logo still open", () => {
    const r = build("I will send the text and photos", [["send the text and photos", "content"]]);
    expect(r.points.find((p) => p.label === "missing" && p.decision === "content")?.title).toBe("Who supplies the logo");
    expect(textOf(r)).toContain('You said "send the text and photos". Who will provide the logo?');
  });

  test("everything covers all three", () => {
    const r = build("I will give everything", [["give everything", "content"]]);
    expect(missing(r)).not.toContain("content");
    expect(askedAbout(r)).not.toContain("content");
  });

  test("a logo we are making is not asked for", () => {
    const r = build("Need a website and a logo", [
      ["website", "deliverable"],
      ["logo", "deliverable"],
    ]);
    expect(textOf(r)).toContain("Who will provide the text and photos?");
  });
});

describe("several unclear things", () => {
  test("their quotes are joined", () => {
    const r = build("Make it simple, then modern, then bold", [
      ["simple", "look", unclear],
      ["modern", "look", unclear],
      ["bold", "look", unclear],
    ]);
    expect(lines(r, "look")).toEqual(['To be confirmed. The client said "simple", "modern" and "bold".']);
    expect(textOf(r)).toContain('You said "simple", "modern" and "bold". What do you mean by that?');
    expect(r.brief.find((f) => f.id === "look")?.lines[0].quote).toBe("simple");
  });

  test("an unclear other detail is asked about even when another is Confirmed", () => {
    const r = build("We are Sweet Crumbs. Something about offers maybe", [
      ["Sweet Crumbs", "other"],
      ["offers", "other", unclear],
    ]);
    expect(textOf(r)).toContain('You said "offers". Can you tell me exactly what you need?');
    expect(lines(r, "other")).toEqual(["Sweet Crumbs", 'To be confirmed. The client said "offers".']);
  });

  test("a line break inside a quote does not reach the question", () => {
    const r = build("a simple\nlayout", [["simple\nlayout", "look", unclear]]);
    expect(textOf(r)).toContain('You said "simple layout".');
  });
});

test("quick mode says no matching words were found", () => {
  const r = build("help", [], "quick");
  expect(r.points[0].reason).toBe("No matching words found. It may be stated in other words.");
});

test("a Confirmed page gives the size its own reason", () => {
  const r = build("A website with a timetable page", [["timetable page", "purpose"]]);
  expect(r.points.find((p) => p.decision === "size")?.reason).toBe("No full list of pages given.");
});
