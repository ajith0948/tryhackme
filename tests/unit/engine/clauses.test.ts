import { describe, expect, test } from "vitest";
import { clauseSignal } from "../../../src/engine/clauses";

const signal = (text: string, words: string) => {
  const start = text.indexOf(words);
  if (start < 0) throw new Error(`test is wrong: "${words}" is not in "${text}"`);
  return clauseSignal(text, { text: words, start, end: start + words.length });
};

test.each([
  ["We don't have a logo yet, but need a website with booking", "website with booking", null],
  ["We don't have a logo yet, but need a website with booking", "logo", "negation"],
  ["No login needed", "login", "negation"],
  ["No login needed", "No login needed", "negation"],
  ["We need a website without login", "website", null],
  ["We need a website without login", "login", "negation"],
  ["Login is not needed", "Login", "negation"],
  ["We need a website and don't want a blog", "website", null],
  ["We don’t want login, payments or chat", "payments", "negation"],
  ["no problem, need a site with booking", "booking", null],
  ["maybe also a blog", "blog", "hedge"],
  ["a blog maybe", "blog", "hedge"],
  ["We need a website and maybe a blog", "website", null],
  ["A website with online ordering, if possible", "online ordering", "hedge"],
  ["Let me know if you can build a website", "website", null],
  ["Not sure about a shop", "shop", "hedge"],
  ["Need it by 5 May", "5 May", null],
  ["5 or 6 pages", "5 or 6 pages", "option"],
  ["We want a blog or a gallery", "gallery", "option"],
  ["A website with a timetable page or calendar", "website", null],
  ["No login needed. Maybe a blog later.", "No login needed", "negation"], // not "hedge"
  ["Budget not more than 20k", "20k", null],
  ["Online order chahiye, login nahi chahiye", "login", "negation"],
  ["Online order chahiye, login nahi chahiye", "Online order", null],
  ["Need a site, blog vendam", "blog", "negation"],
  ["shayad gallery", "gallery", "hedge"],
])("%j: %j is %s", (text, words, expected) => {
  const start = text.indexOf(words);
  const quote = { text: words, start, end: start + words.length };
  expect(clauseSignal(text, quote)).toBe(expected);
});

// Our own cases, one group for each rule in RULES.md section 5.

type Case = [string, string, string | null];
const check = (cases: Case[]) =>
  test.each(cases)("%j: %j is %s", (text, words, expected) => {
    expect(signal(text, words)).toBe(expected);
  });

describe("splitting never happens between two digits", () => {
  check([
    // Split at "1,000", "people will book online" would be its own clause and lose the "Maybe".
    ["Maybe 1,000 people will book online", "book online", "hedge"],
    ["Maybe at 7:30 people will book online", "book online", "hedge"],
    // A comma with a space after it still splits.
    ["Maybe 5, we need 10 pages", "10 pages", null],
  ]);
});

describe("splitting at but, though, although, except, unless and however", () => {
  check([
    ["Maybe a blog but a website with booking", "website", null],
    ["Maybe a blog but a website with booking", "blog", "hedge"],
    ["No blog though a website is needed", "website", null],
    ["No blog although a website is needed", "website", null],
    ["No blog however a website is needed", "website", null],
    ["No blog except a website is needed", "website", null],
    ["Maybe a blog unless a website is enough", "website", null],
    ["Maybe a blog But a website", "website", null], // any capitals
  ]);
});

describe("splitting at and", () => {
  check([
    ["We need a website and we might add a blog", "website", null],
    ["We need a website and we might add a blog", "blog", "hedge"],
    ["We need a website and don’t want a blog", "website", null], // curly
    ["We need a website and no blog", "website", null],
    ["We need a website and not a blog", "website", null],
    ["We need a website and perhaps a blog", "website", null],
    ["Maybe a blog and please add booking", "booking", null],
    ["Maybe a blog AND we want booking", "booking", null],
    // "and" before any other word does not split, so the "No" covers both.
    ["No login and payments", "payments", "negation"],
    ["Maybe a blog and gallery", "gallery", "hedge"],
  ]);
});

describe("not a hedge: if straight after know, see, check, ask, me or wondering", () => {
  check([
    ["Can you check if booking works", "booking", null],
    ["Tell me if a blog helps", "blog", null],
    ["I was wondering if you build websites", "websites", null],
    ["Please see if a shop is possible", "shop", null],
    ["Ask if login is needed", "login", null],
    ["If possible a shop", "shop", "hedge"],
    ["A shop if possible", "shop", "hedge"],
    // "if" after some other word is still a hedge.
    ["Tell us if a blog helps", "blog", "hedge"],
  ]);
});

describe("not a negation: no or not straight before more than, less than or over", () => {
  check([
    ["Not more than 5 pages", "5 pages", null],
    ["No less than 10 photos", "10 photos", null],
    ["Budget not over 20k", "20k", null],
    ["Not 5 pages", "5 pages", "negation"],
    ["No more pages", "pages", "negation"], // "more" alone is not "more than"
  ]);
});

describe("not an option: or straight before less, more, under, over, below or above", () => {
  check([
    ["Budget 5000 or less", "5000", null],
    ["Budget 5000 or more", "5000", null],
    ["Budget 20k or under", "20k", null],
    ["10 pages or over", "10 pages", null],
    ["Budget 20k or below", "20k", null],
    ["Budget 20k or above", "20k", null],
    ["Budget 20k or 30k", "20k", "option"],
    ["Either a blog", "blog", "option"],
  ]);
});

describe("where a signal counts", () => {
  check([
    // hedge as the clause's last word, even when not straight after the quote
    ["A blog for the shop maybe", "blog", "hedge"],
    // hedge phrases of several words
    ["A shop would be nice", "shop", "hedge"],
    ["Thinking of a blog", "blog", "hedge"],
    ["Booking is optional", "Booking", "hedge"],
    // a hedge before the quote in the same clause
    ["A blog maybe for the shop", "shop", "hedge"],
    // negation after the quote only as not / n't followed by a need word
    ["Login for staff isn't required", "Login", "negation"],
    ["A website is not necessary", "website", "negation"],
    ["Login not wanted", "Login", "negation"],
    ["A website that is not slow", "website", null],
    // option: only within 4 words of the quote
    ["Website with a big menu page or calendar", "Website", null],
    ["Website with a menu or calendar", "Website", "option"],
  ]);
});

describe("trailing hedge", () => {
  check([
    ["Online ordering - maybe", "Online ordering", "hedge"],
    ["Online ordering – if possible", "Online ordering", "hedge"], // en dash
    ["Online ordering; if we can", "Online ordering", "hedge"],
    ["Online ordering, would be nice", "Online ordering", "hedge"],
    // More than 4 words is not a trailing hedge.
    ["Need online ordering, perhaps you can also suggest a logo", "online ordering", null],
    // "and" is not a comma, semicolon or dash.
    ["Online ordering and maybe delivery", "Online ordering", null],
    // A dash with no spaces is not a break, so the "Maybe" still reaches.
    ["Maybe a pre-order page", "order page", "hedge"],
  ]);
});

describe("lists carry on after a comma", () => {
  check([
    ["No login, payments, chat", "chat", "negation"], // inherited from an inherited clause
    ["Maybe a blog, gallery", "gallery", "hedge"],
    ["No login, just booking", "booking", null],
    ["No login, only booking", "booking", null],
    ["No login, but booking", "booking", null],
    ["No login, booking please", "booking", null],
    ["No login, we want booking", "booking", null],
    ["Login nahi, booking chahiye", "booking", null],
    // Only after a comma.
    ["No login; booking", "booking", null],
    // A blocked clause stops the chain.
    ["No login, we want booking, a gallery", "gallery", null],
  ]);
});

describe("curly and straight apostrophes", () => {
  check([
    ["We don’t want a blog", "blog", "negation"],
    ["Login isn’t needed", "Login", "negation"],
    ["We dont want a blog", "blog", "negation"],
    ["Login isnt needed", "Login", "negation"],
    ["We can’t pay much", "pay", "negation"],
    ["We cannot pay much", "pay", "negation"],
  ]);
});

describe("Hindi and Tamil negation counts anywhere in the clause", () => {
  check([
    ["Login venam", "Login", "negation"],
    ["Blog illai, website venum", "Blog", "negation"],
    ["Blog illai, website venum", "website", null],
    ["Payment abhi nahin", "Payment", "negation"],
  ]);
});

describe("a quote covering several clauses", () => {
  check([
    // "before" looks in the first clause
    ["Maybe a blog, a website with booking", "blog, a website", "hedge"],
    // "after" looks in the last clause
    ["A website, a blog maybe", "website, a blog", "hedge"],
    ["A website, a blog is not needed", "website, a blog", "negation"],
    // a signal inside, in a middle clause
    ["A website, no login, a shop", "website, no login, a shop", "negation"],
  ]);
});

describe("which signal wins", () => {
  check([
    ["Maybe no login", "login", "hedge"],
    ["No blog or gallery", "gallery", "negation"],
    ["Maybe a blog or gallery", "gallery", "hedge"],
  ]);
});

describe("hedges that come late or on their own", () => {
  check([
    // "if" anywhere after the quote in the same clause
    ["Need online ordering for the shop if possible", "online ordering", "hedge"],
    ["Add booking to the site if its possible", "booking", "hedge"],
    // "maybe later" anywhere after the quote
    ["A blog on the site maybe later", "blog", "hedge"],
    // a clause that is only a hedge counts against the clause before it, even after "but"
    ["We need a shop but maybe later", "shop", "hedge"],
    // ... and an "if" one at the start counts against the clause after it
    ["If possible, we need online ordering", "online ordering", "hedge"],
    // "may" and "could"
    ["We may need a blog", "blog", "hedge"],
    ["We could add a gallery", "gallery", "hedge"],
    // but a hedge about something else does not spill back
    ["We need a website, and maybe a blog", "website", null],
    ["We need a website, but maybe a blog too", "website", null],
    ["Need it by 5 May", "5 May", null],
  ]);
});

describe("judgement calls: when in doubt, ask the client", () => {
  check([
    // A bracket is a break like a comma, so a short hedge inside it counts.
    ["Online ordering (if possible)", "Online ordering", "hedge"],
    ["Online ordering: not sure", "Online ordering", "hedge"],
    // "not" followed later in the clause by a need word still counts.
    ["Login is not really needed", "Login", "negation"],
    // "no need" after the quote is common Indian English.
    ["Login no need", "Login", "negation"],
  ]);
});

describe("review 0.0: a bare no after a clause", () => {
  check([
    ["Login: not needed", "Login", "negation"],
    ["Login - no", "Login", "negation"],
    ["Blog (not needed)", "Blog", "negation"],
    ["Login - not now", "Login", "negation"],
    ["Login not reqd", "Login", "negation"],
    ["Login not mandatory", "Login", "negation"],
    ["Login ki zarurat nhi hai", "Login", "negation"],
    ["Login nai chahiye", "Login", "negation"],
    ["Login mat rakhna", "Login", "negation"],
    ["Login vendaam", "Login", "negation"],
    ["Login venda", "Login", "negation"],
    ["Login thevai ila", "Login", "negation"],
    ["Need a website, no login", "website", null],
    ["Nai website chahiye", "website", null],
    ["A yoga mat shop website", "website", null],
  ]);
});

describe("review 0.5: headings and other hedges", () => {
  check([
    ["Maybe later: blog", "blog", "hedge"],
    ["Optional - online payment", "online payment", "hedge"],
    ["Good to have: blog, testimonials", "testimonials", "hedge"],
    ["Nice to have:\n- online ordering", "online ordering", "hedge"],
    ["Must have:\n- menu page\nNice to have:\n- online ordering", "menu page", null],
    ["Nice to have:\n- blog\n\nWe need online ordering", "online ordering", null],
    ["Blog in phase two", "Blog", "hedge"],
    ["Blog later on", "Blog", "hedge"],
    ["Blog can be added later", "Blog", "hedge"],
    ["Blog later", "Blog", null],
  ]);
});
