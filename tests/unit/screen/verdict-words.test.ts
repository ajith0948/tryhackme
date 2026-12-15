import { describe, expect, test } from "vitest";
import {
  VERDICT_TITLE,
  answeredText,
  looksLikeAnswer,
  plural,
  unclearWords,
  verdictLine,
} from "@/lib/verdict-words";

const first = { afterReply: false, nothingAsked: false, replyConfirmed: false };
const reply = { afterReply: true, nothingAsked: false, replyConfirmed: true };

describe("verdict words", () => {
  test("the titles speak plainly", () => {
    expect(VERDICT_TITLE).toEqual({
      ready: "You're good to go",
      almost: "Nearly there",
      open: "Not ready yet",
      quick: "Quick check only",
    });
  });

  test("ready: the reply answered everything, or nothing is left to ask", () => {
    const ready = { kind: "ready" as const, toAsk: 0, optional: 0 };
    expect(verdictLine(ready, { afterReply: true, nothingAsked: true, replyConfirmed: true })).toBe(
      "The reply answered everything. Check the brief, then start the work.",
    );
    expect(verdictLine(ready, { afterReply: false, nothingAsked: true, replyConfirmed: false })).toBe(
      "Nothing left to ask. Check the brief, then start the work.",
    );
    // The user removed the last questions themselves: the reply did not answer everything.
    expect(verdictLine(ready, reply)).toBe("Nothing left to ask. Check the brief, then start the work.");
  });

  test("ready: a reply that confirmed nothing new is not said to have answered everything", () => {
    const ready = { kind: "ready" as const, toAsk: 0, optional: 0 };
    expect(verdictLine(ready, { afterReply: true, nothingAsked: true, replyConfirmed: false })).toBe(
      "Nothing left to ask. Check the brief, then start the work.",
    );
  });

  test("almost: one or two more questions", () => {
    expect(verdictLine({ kind: "almost", toAsk: 1, optional: 0 }, reply)).toBe(
      "Ask 1 more question, then you're good to go.",
    );
    expect(verdictLine({ kind: "almost", toAsk: 2, optional: 0 }, first)).toBe(
      "Ask 2 more questions, then you're good to go.",
    );
  });

  test("open: the first review says where the reply goes", () => {
    const open = { kind: "open" as const, toAsk: 7, optional: 2 };
    expect(verdictLine(open, first)).toBe(
      "Ask these 7 questions first. When the client answers, paste their reply under their message.",
    );
    expect(verdictLine(open, reply)).toBe("Ask these 7 questions, then you're good to go.");
  });

  test("quick check", () => {
    expect(verdictLine({ kind: "quick", toAsk: 3, optional: 0 }, first)).toBe(
      "The AI was unavailable, so nothing could be confirmed yet. Try again for a full review.",
    );
  });

  test("plural and the Unclear count", () => {
    expect(plural(1, "Copy question", "Copy questions")).toBe("Copy question");
    expect(plural(3, "Copy question", "Copy questions")).toBe("Copy questions");
    expect(unclearWords(5, 0)).toBe("5 unclear");
    expect(unclearWords(5, 2)).toBe("5 unclear (2 answered in the reply)");
  });
});

/** A Confirmed point as the row gets it: its title, and the client's words (the title itself when not given). */
const point = (text: string, quote = text) => ({ text, quote });

describe("answeredText", () => {
  test("one item, as it is", () => {
    expect(answeredText("Payment", [point("UPI")])).toBe("UPI");
  });

  test("does not say the topic twice", () => {
    expect(answeredText("Deadline", [point("Deadline: 1 November 2026")])).toBe("1 November 2026");
    expect(answeredText("Pages", [point("pages: Home, Menu, Order")])).toBe("Home, Menu, Order");
    expect(answeredText("Budget", [point("Budget")])).toBe("");
    expect(answeredText("Budget", [point("Budget of 30,000 rupees")])).toBe("30,000 rupees");
    expect(answeredText("Payment", [point("Payment by UPI")])).toBe("UPI");
    expect(answeredText("Deadline", [point("Deadline 1 November 2026")])).toBe("1 November 2026");
    expect(answeredText("Pages", [point("Three pages")])).toBe("Three");
    expect(answeredText("Pages", [point("5 pages")])).toBe("5");
    expect(answeredText("Domain and hosting", [point("Domain name and hosting")])).toBe("");
    expect(answeredText("Domain", [point("Sweetcrumbs.in")])).toBe("Sweetcrumbs.in");
  });

  test("a word that only starts like the topic, or answers part of it, stays", () => {
    expect(answeredText("Delivery or pickup", [point("Pickup")])).toBe("Pickup");
    expect(answeredText("Budget", [point("Budget is flexible")])).toBe("flexible");
    expect(answeredText("Pages", [point("Pagesetter")])).toBe("Pagesetter");
    expect(answeredText("Look and feel", [point("Rough budget")])).toBe("Rough budget");
  });

  test("both halves of a choice are an answer, not the topic over again", () => {
    for (const both of ["Delivery and pickup", "Pickup & delivery", "Both delivery and pickup"]) {
      expect(answeredText("Delivery or pickup", [point(both)])).toBe(both);
    }
    expect(answeredText("Delivery or pickup", [point("Delivery or pickup")])).toBe("");
  });

  test("a count with the page names shows the names", () => {
    expect(answeredText("Pages", [point("Three pages: Home, Timetable and Contact")])).toBe("Home, Timetable and Contact");
    expect(answeredText("Pages", [point("3 pages - Home, Menu and Contact")])).toBe("Home, Menu and Contact");
    expect(answeredText("Pages", [point("3 pages (Home, Menu and Contact)")])).toBe("Home, Menu and Contact");
  });

  test("the engine's 'The client said' is left out: the list's heading says it", () => {
    expect(
      answeredText("Content", [
        point('The client said "we will write the text"', "we will write the text"),
        point('The client said "nephew will make the logo"', "nephew will make the logo"),
      ]),
    ).toBe("we will write the text and nephew will make the logo");
  });

  test("several items read like a sentence, the later ones in lower case when the client wrote them so", () => {
    expect(
      answeredText("Content", [
        point("Write the text", "We will write the text, send the photos and make the logo"),
        point("Send the photos", "We will write the text, send the photos and make the logo"),
        point("Make the logo", "We will write the text, send the photos and make the logo"),
      ]),
    ).toBe("Write the text, send the photos and make the logo");
    expect(answeredText("Payment", [point("UPI", "UPI"), point("UPI")])).toBe("UPI");
  });

  test("names and acronyms keep their capitals in the middle of the row", () => {
    expect(answeredText("Payment", [point("Cash", "cash or UPI"), point("UPI", "cash or UPI")])).toBe("Cash and UPI");
    expect(
      answeredText("Pages", [point("Home", "Home, Menu and Contact pages"), point("Menu", "Home, Menu and Contact pages")]),
    ).toBe("Home and Menu");
    expect(answeredText("Login", [point("Email", "by email"), point("Google", "with Google or Facebook")])).toBe(
      "Email and Google",
    );
  });

  test("items with their own commas are kept apart with a semicolon", () => {
    expect(answeredText("Pages", [point("Home, Menu"), point("Contact", "Home, Menu and Contact")])).toBe("Home, Menu; Contact");
  });

  test("what the client wants comes first, then what they do not want, in plain words", () => {
    const quote = "No delivery, customers pick up from the shop.";
    // The client said "no delivery" first, and the point order follows: here the wanted item still leads the row.
    expect(
      answeredText("Delivery or pickup", [point("Pickup from the shop", quote)], [point("Delivery", quote)]),
    ).toBe("Pickup from the shop, no delivery");
    expect(answeredText("Delivery or pickup", [point("Pickup only")], [point("Delivery", "no delivery")])).toBe(
      "Pickup only, no delivery",
    );
    expect(answeredText("What it must do", [], [point("Blog", "No blog")])).toBe("no blog");
    expect(answeredText("What it must do", [point("Menu page")], [point("Blog", "No blog"), point("Login", "no login")])).toBe(
      "Menu page, no blog and no login",
    );
  });

  test("an unwanted item is never worded as a wanted one", () => {
    const text = answeredText("Delivery or pickup", [point("Pickup from the shop")], [point("Delivery")]);
    expect(text).not.toMatch(/not wanted/i);
    expect(text.indexOf("Pickup")).toBeLessThan(text.indexOf("no delivery"));
    // A title that already says no is not given a second one.
    expect(answeredText("Content", [], [point("No blog", "No blog please")])).toBe("no blog");
    expect(answeredText("Content", [], [point("Without a logo")])).toBe("without a logo");
  });

  test("an item both wanted and unwanted is shown once, as wanted", () => {
    expect(answeredText("Payment", [point("UPI")], [point("UPI")])).toBe("UPI");
  });
});

describe("looksLikeAnswer", () => {
  test("a real answer", () => {
    expect(looksLikeAnswer("Customers pay by UPI.")).toBe(true);
    expect(looksLikeAnswer("Budget is 30,000 rupees")).toBe(true);
    expect(looksLikeAnswer("Yes, pickup from the shop.")).toBe(true);
  });

  test("a short answer is an answer", () => {
    for (const text of ["UPI", "UPI only", "30000 rupees", "5 pages", "No delivery", "1 Nov", "Pickup only", "Not wanted"]) {
      expect(looksLikeAnswer(text), text).toBe(true);
    }
  });

  test("any number is an answer", () => {
    for (const text of ["5", "\u20B930,000", "ok 5", "3.5k", "yes, 2"]) {
      expect(looksLikeAnswer(text), text).toBe(true);
    }
  });

  test("an empty reply is not an answer", () => {
    for (const text of ["", "   ", "\n", "...", "!!"]) {
      expect(looksLikeAnswer(text), JSON.stringify(text)).toBe(false);
    }
  });

  test("only ok, yes, thanks and the like is not an answer", () => {
    for (const text of [
      "ok",
      "Ok.",
      "ok thanks",
      "sure",
      "yes",
      "yes that is all",
      "ok okay yes",
      "Thank you sir!",
      "Sure, that's fine, thanks",
      "Yes it is ok",
      "No no no",
      "Hi, ok, fine, thanks",
    ]) {
      expect(looksLikeAnswer(text), text).toBe(false);
    }
  });
});
