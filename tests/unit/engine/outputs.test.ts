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
const excluded: Partial<Point> = { exclusion: true };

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

  test.each([
    ["My son will keep the items and prices up to date", "ordering-upkeep", "online ordering"],
    ["We keep the booking times up-to-date ourselves", "booking-timetable", "bookings"],
  ] as const)("%s answers %s", (words, decision, feature) => {
    const r = build(`Need ${feature}. ${words}.`, [
      [feature, "purpose"],
      [words, decision],
    ]);
    expect(askedAbout(r)).not.toContain(decision);
    expect(r.points.find((p) => p.quote?.text === words)?.decision).toBe(decision);
  });
});

describe("a follow-up point that only names the feature is a feature", () => {
  test("an Unclear blog is a yes or no, not 'who writes it'", () => {
    const r = build("Maybe a blog later", [["blog", "blog-who", unclear]]);
    expect(textOf(r)).toContain('You said "blog". Should that be part of this project: yes, no, or later?');
    expect(askedAbout(r)).not.toContain("blog-who");
  });

  test("asking for a login does not say who can sign up", () => {
    const r = build("We need login", [["login", "login-who"]]);
    expect(askedAbout(r)).toContain("login-who");
    expect(r.points.find((p) => p.label === "confirmed")?.decision).toBe("purpose");
  });

  test("a refused login is a refused feature", () => {
    const r = build("No login needed", [["login", "login-who", { exclusion: true, title: "Login" }]]);
    expect(r.points[0]).toMatchObject({ decision: "purpose", exclusion: true });
    expect(lines(r, "exclusions")).toEqual(["Login"]);
  });

  test("an answer stays an answer", () => {
    const r = build("Login for staff, cash on delivery", [
      ["Login for staff", "login-who"],
      ["cash on delivery", "ordering-payment"],
    ]);
    expect(r.points.slice(0, 2).map((p) => p.decision)).toEqual(["ordering-payment", "login-who"]);
  });

  test("the same words are not listed twice", () => {
    const r = build("We want a blog", [
      ["blog", "purpose"],
      ["blog", "blog-who"],
    ]);
    expect(r.points.filter((p) => p.label === "confirmed")).toHaveLength(1);
    expect(r.checklist).toHaveLength(1);
  });
});

describe("a website only if the client really asked for one", () => {
  test.each([
    ["No website for now, just a logo.", [["No website", "deliverable", excluded], ["logo", "deliverable"]]],
    ["Need website or app, you tell which is better.", [["website or app", "deliverable", unclear]]],
    ["Not a website pa, we need an app.", [["website", "deliverable", unclear]]],
    ["We have a construction site, need a banner.", [["site", "deliverable", unclear]]],
    ["Mail info@my-website.com for the poster", []],
  ] as [string, Made[]][])("%s", (text, made) => {
    const r = build(text, made);
    expect(r.projectType).toBe("general");
    expect(textOf(r)).not.toMatch(/website do for you|Which pages|hosting/);
  });

  test("a later clean mention still counts", () => {
    const r = build("We don't have a website yet. Need a website.", [["website", "deliverable", unclear]]);
    expect(r.projectType).toBe("website");
  });
});

describe("no follow-up question without its trigger", () => {
  test.each([
    ["Need a website. No online ordering. People pay by cash at shop.", "pay by cash", "ordering-payment"],
    ["Website venum. Maybe we will update the timings ourselves.", "update the timings", "booking-timetable"],
  ] as const)("%s", (text, words, decision) => {
    const r = build(text, [[words, decision, unclear]]);
    expect(textOf(r)).not.toMatch(/online ordering|booking/i);
    expect(textOf(r)).toContain(`You said "${words}". Can you tell me exactly what you need?`);
  });

  test("with the trigger it keeps its own question", () => {
    const r = build("Need online ordering. Maybe cash on delivery.", [
      ["online ordering", "purpose"],
      ["cash on delivery", "ordering-payment", unclear],
    ]);
    expect(askedAbout(r)).toContain("ordering-payment");
  });
});

describe("what is not asked, and what still is", () => {
  test("a refused logo is not asked for", () => {
    const r = build("Need a website. No logo needed.", [
      ["website", "deliverable"],
      ["No logo needed", "deliverable", excluded],
    ]);
    expect(textOf(r)).toContain("Who will provide the text and photos?");
  });

  test("a logo job is still a logo job when the AI is unsure or away", () => {
    const r = build("Need a logo for my shop.", [["logo", "deliverable", unclear]], "quick");
    expect(askedAbout(r)).not.toContain("content");
    const both = build("Need a logo and a website.", [["logo", "deliverable", unclear]], "quick");
    expect(askedAbout(both)).toContain("content");
  });

  test.each([
    ["I have a domain.", "I have a domain", "Do you already have hosting?", "Hosting"],
    ["I have hosting.", "I have hosting", "Do you already have a domain name?", "Domain name"],
  ])("%s leaves the other half open", (extra, words, question, title) => {
    const r = build(`Need a website. ${extra}`, [
      ["website", "deliverable"],
      [words, "hosting"],
    ]);
    expect(textOf(r)).toContain(question);
    expect(r.points.find((p) => p.label === "missing" && p.decision === "hosting")?.title).toBe(title);
  });

  test("a second, unsure deliverable is still asked about", () => {
    const r = build("I need a website. Maybe an app also later.", [
      ["website", "deliverable"],
      ["app", "deliverable", unclear],
    ]);
    expect(textOf(r)).toContain('You said "app". Should that be part of this project: yes, no, or later?');
    expect(lines(r, "deliverables")).toEqual(["Website", 'To be confirmed. The client said "app".']);
  });

  test("an unsure extra about the budget is still asked about", () => {
    const r = build("Budget is 15000. Can stretch a bit.", [
      ["15000", "budget"],
      ["Can stretch a bit", "budget", unclear],
    ]);
    expect(textOf(r)).toContain('You said "Can stretch a bit". What budget range do you have in mind?');
    expect(lines(r, "budget")).toHaveLength(2);
  });

  test("a later exact budget answers an earlier vague one", () => {
    const r = build("Budget is flexible.\n\nOur budget is 30,000 rupees.", [
      ["Budget is flexible", "budget", unclear],
      ["30,000 rupees", "budget"],
    ]);
    expect(askedAbout(r)).not.toContain("budget");
    expect(lines(r, "budget")).toEqual(["30,000 rupees"]);
    // It is still the client's vague words, so it stays in the list as Unclear.
    expect(r.points.find((p) => p.decision === "budget" && p.label === "unclear")?.quote?.text).toBe("Budget is flexible");
    expect(r.summary.unclear).toBe(1);
  });

  test("a vague budget remark after the amount is still asked about", () => {
    const r = build("Budget is 30,000 rupees, but flexible.", [
      ["30,000 rupees", "budget"],
      ["flexible", "budget", unclear],
    ]);
    expect(textOf(r)).toContain('You said "flexible". What budget range do you have in mind?');
    expect(lines(r, "budget")).toEqual(["30,000 rupees", 'To be confirmed. The client said "flexible".']);
  });

  test("only the vague budget remarks after the amount are asked about", () => {
    const r = build("Budget is flexible. Budget is 30000. Can stretch a bit.", [
      ["Budget is flexible", "budget", unclear],
      ["30000", "budget"],
      ["Can stretch a bit", "budget", unclear],
    ]);
    expect(textOf(r)).toContain('You said "Can stretch a bit". What budget range do you have in mind?');
    expect(textOf(r)).not.toContain("Budget is flexible");
    expect(lines(r, "budget")).toEqual(["30000", 'To be confirmed. The client said "Can stretch a bit".']);
  });

  test("a vague budget remark in the same sentence as the amount is still asked about", () => {
    const r = build("Our flexible budget is 30,000 rupees", [
      ["flexible budget", "budget", unclear],
      ["30,000 rupees", "budget"],
    ]);
    expect(textOf(r)).toContain('You said "flexible budget". What budget range do you have in mind?');
    expect(lines(r, "budget")).toEqual(["30,000 rupees", 'To be confirmed. The client said "flexible budget".']);
  });

  test("a later deliverable does not answer an earlier unsure one", () => {
    const r = build("Maybe an app also. I need a website.", [
      ["app", "deliverable", unclear],
      ["website", "deliverable"],
    ]);
    expect(textOf(r)).toContain('You said "app". Should that be part of this project: yes, no, or later?');
    expect(lines(r, "deliverables")).toEqual(["Website", 'To be confirmed. The client said "app".']);
  });

  test.each(["sweetcrumbs.in", "www.example.com", "shop.co.in", "SweetCrumbs.in"])(
    "a domain name like %s counts as having a domain",
    (domain) => {
      const r = build(`Need a website. We need hosting. We already have the domain ${domain}.`, [
        ["website", "deliverable"],
        ["need hosting", "hosting"],
        [domain, "hosting"],
      ]);
      expect(textOf(r)).not.toMatch(/domain name/i);
      expect(askedAbout(r)).not.toContain("hosting");
      expect(missing(r)).not.toContain("hosting");
    },
  );

  test.each([
    "Need hosting, mail info@sweetcrumbs.in",
    "Need hosting, e.g. on a server",
    "Need hosting from Rs. 500",
    "Need hosting for Next.js",
  ])(
    "%s is not a domain name",
    (words) => {
      const r = build(`Need a website. ${words}`, [
        ["website", "deliverable"],
        [words, "hosting"],
      ]);
      expect(textOf(r)).toContain("Do you already have a domain name?");
    },
  );

  test.each([
    "Our domain is sweetcrumbs.in",
    "We already have sweetcrumbs.in and hosting on hostinger.in",
    "Hosting on hostinger.in for sweetcrumbs.in",
  ])("%s counts as having a domain", (words) => {
    const r = build(`Need a website. We need hosting. ${words}.`, [
      ["website", "deliverable"],
      ["need hosting", "hosting"],
      [words, "hosting"],
    ]);
    expect(textOf(r)).not.toMatch(/domain name/i);
    expect(missing(r)).not.toContain("hosting");
  });

  // The name after "on", "with" and the like is the hosting company, not the client's own domain.
  // Only a lowercase ending counts, so a missing space before a new sentence is not a domain.
  test.each([
    "We have hosting on hostinger.in",
    "Hosting with GoDaddy.com",
    "We need hosting.In addition",
    "Hosting From hostinger.in",
    "Hosted at hostinger.in",
    "Hosting via www.hostinger.in",
    "Hosting through hostinger.com",
    "Hosting using hostinger.in",
    "Hosted by Hostinger.com",
  ])("%s still asks for a domain name", (words) => {
    const r = build(`Need a website. ${words}.`, [
      ["website", "deliverable"],
      [words, "hosting"],
    ]);
    expect(textOf(r)).toContain("Do you already have a domain name?");
    expect(r.points.find((p) => p.label === "missing" && p.decision === "hosting")?.title).toBe("Domain name");
  });

  test("the same feature said twice is listed once", () => {
    const r = build("Want online ordering. Ordering is must.", [
      ["online ordering", "purpose"],
      ["Ordering", "ordering-payment"],
    ]);
    expect(r.checklist).toHaveLength(1);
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

// ---------------------------------------------------------------------------------------------
// Review round 1: findings 15 and 23 (engine).
// ---------------------------------------------------------------------------------------------

describe("review #15: answers take the place of 'to be confirmed' in the checklist", () => {
  const text = "Need a website for online ordering. Pages: Home, Menu, Order, About and Contact. Pay by UPI, pickup only.";

  test("confirmed pages and answers are listed", () => {
    const r = build(text, [
      ["website", "deliverable"],
      ["online ordering", "purpose"],
      ["Home, Menu, Order, About and Contact", "size"],
      ["UPI", "ordering-payment"],
      ["pickup only", "ordering-delivery"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual([
      "Website (Home, Menu, Order, About and Contact)",
      "Online ordering (UPI, pickup only)",
    ]);
  });

  test("what is still open stays after the answers", () => {
    const r = build(text, [
      ["website", "deliverable"],
      ["online ordering", "purpose"],
      ["UPI", "ordering-payment"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual([
      "Website (pages to be confirmed)",
      "Online ordering (UPI; delivery or pickup to be confirmed)",
    ]);
  });

  test("the page names come from the part after a colon", () => {
    const r = build("Need a website, 3 pages: Home, Menu and Contact.", [
      ["website", "deliverable"],
      ["3 pages: Home, Menu and Contact", "size"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual(["Website (Home, Menu and Contact)"]);
  });

  test("an Unclear answer adds nothing", () => {
    const r = build(text, [
      ["website", "deliverable"],
      ["online ordering", "purpose"],
      ["Home, Menu, Order, About and Contact", "size", unclear],
      ["UPI", "ordering-payment", unclear],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual([
      "Website (pages to be confirmed)",
      "Online ordering (payment and delivery or pickup to be confirmed)",
    ]);
  });

  test("a bare count adds no names", () => {
    const r = build("Need a website, 5 pages.", [
      ["website", "deliverable"],
      ["5 pages", "size"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual(["Website"]);
  });

  test("a delivery answer is not listed when delivery is turned off", () => {
    const r = build("Need online ordering, no delivery. UPI only.", [
      ["online ordering", "purpose"],
      ["no delivery", "purpose", { exclusion: true, title: "Delivery" }],
      ["UPI", "ordering-payment"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual(["Online ordering (UPI)"]);
  });

  test("the checklist does not depend on the category the point carries", () => {
    const r = build("Need a website.", [["website", "deliverable", { category: "constraints" }]]);
    expect(r.checklist.map((c) => c.text)).toEqual(["Website (pages to be confirmed)"]);
  });
});

describe("review #23: a name counts as the client's domain only when the words say it is theirs", () => {
  const hosted = (words: string) =>
    build(`Need a website. We need hosting. ${words}.`, [
      ["website", "deliverable"],
      [words, "hosting"],
    ]);
  const quotedAlone = (sentence: string, name: string) =>
    build(`Need a website. ${sentence}.`, [
      ["website", "deliverable"],
      [name, "hosting"],
    ]);

  test.each([
    "Our hosting is hostinger.in",
    "We use hostinger.in for hosting",
    "Hosting: hostinger.in",
    "Hosting provider is Hostinger.com",
    "hosting (hostinger.in)",
    "hosting on the hostinger.in plan",
    "Hosting upon hostinger.in",
    "Hosting is paid for, email info@sweetcrumbs.in",
    "Hosting on a Next.js server",
    "Hosting e.g. AWS",
    "Hosting Rs. 500 per month",
    "Hosting from hostinger.in",
    "Our site is at sweetcrumbs.in",
  ])("%s still asks for a domain name", (words) => {
    const r = hosted(words);
    expect(textOf(r)).toMatch(/Do you already have a domain name/);
    expect(missing(r)).toContain("hosting");
  });

  test.each([
    "Our domain is sweetcrumbs.in",
    "We already have sweetcrumbs.in and hosting on hostinger.in",
    "Hosting on hostinger.in for sweetcrumbs.in",
    "I bought sweetcrumbs.in",
    "We have our own sweetcrumbs.in",
    "Hosting on hostinger.in, my site is sweetcrumbs.in",
  ])("%s counts as having a domain", (words) => {
    const r = hosted(words);
    expect(textOf(r)).not.toMatch(/domain name/i);
  });

  test("a name quoted alone is judged by the words before it in the message", () => {
    const own = quotedAlone("We already have the domain sweetcrumbs.in", "sweetcrumbs.in");
    expect(textOf(own)).not.toMatch(/domain name/i);
    // Nothing says the name is theirs, so both halves are asked.
    const company = quotedAlone("We have hosting on hostinger.in", "hostinger.in");
    expect(textOf(company)).toContain("Do you already have a domain name and hosting?");
    const bare = quotedAlone("sweetcrumbs.in", "sweetcrumbs.in");
    expect(textOf(bare)).toContain("Do you already have a domain name and hosting?");
  });

  test("the word domain still counts in any case", () => {
    expect(textOf(hosted("Domain: not sure yet"))).not.toMatch(/Do you already have a domain name\?/);
  });
});

// ---------------------------------------------------------------------------------------------
// Review round 1, second look: what the first fixes missed.
// ---------------------------------------------------------------------------------------------

describe("review #23: names the first fix still got wrong", () => {
  const hosted = (words: string, quote = words) =>
    build(`Need a website. ${words}.`, [
      ["website", "deliverable"],
      [quote, "hosting"],
    ]);

  test.each([
    "We have hostinger.in hosting",
    "We have Hostinger.com for hosting",
    "We have hostinger.in as our host",
    "We have a Hostinger.com account",
    "We got a hostinger.in plan",
    "Our hosting provider for the site is hostinger.in",
    "We pay for hostinger.in",
  ])("%s still asks for a domain name", (words) => {
    const r = hosted(words);
    expect(textOf(r)).toMatch(/Do you already have a domain name/);
    expect(missing(r)).toContain("hosting");
  });

  test("the words after a short quote count too", () => {
    expect(textOf(hosted("We have hostinger.in hosting", "We have hostinger.in"))).toMatch(/Do you already have a domain name/);
  });

  test.each(["We have sweetcrumbs.in hosted on hostinger.in", "We have hosting for sweetcrumbs.in"])(
    "%s counts as having a domain",
    (words) => expect(textOf(hosted(words))).not.toMatch(/domain name/i),
  );

  test("a hosting word on the next line does not turn the client's domain into a company", () => {
    const r = build("Need a website.\nWe have sweetcrumbs.in\nHosting is needed", [
      ["website", "deliverable"],
      ["We have sweetcrumbs.in", "hosting"],
    ]);
    expect(textOf(r)).toContain("Do you already have hosting?");
    expect(textOf(r)).not.toMatch(/domain name/i);
  });

  // The question is "Do you already have a domain name and hosting?", so these answer it.
  test.each(["Yes, we have both", "We already have both of them", "My nephew will handle it", "We have an AWS account"])(
    "%s settles it: the question is not asked again",
    (words) => {
      const r = hosted(words);
      expect(askedAbout(r)).not.toContain("hosting");
      expect(missing(r)).not.toContain("hosting");
    },
  );
});

describe("review #15: the pages belong to the website", () => {
  test("a logo named first does not get the page names, or 'pages to be confirmed'", () => {
    const text = "Need a logo and a website. Pages: Home, Menu and Contact.";
    const both: Made[] = [["logo", "deliverable"], ["website", "deliverable"]];
    expect(build(text, both).checklist.map((c) => c.text)).toEqual(["Logo", "Website (pages to be confirmed)"]);
    expect(build(text, [...both, ["Home, Menu and Contact", "size"]]).checklist.map((c) => c.text)).toEqual([
      "Logo",
      "Website (Home, Menu and Contact)",
    ]);
  });

  test("names in brackets are read too", () => {
    const r = build("Need a website, 3 pages (Home, Menu and Contact).", [
      ["website", "deliverable"],
      ["3 pages (Home, Menu and Contact)", "size"],
    ]);
    expect(r.checklist.map((c) => c.text)).toEqual(["Website (Home, Menu and Contact)"]);
  });
});
