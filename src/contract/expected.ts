/**
 * Two complete results, written by hand from docs/person-1-engine/RULES.md.
 * Person 1 tests the engine against them. Person 2 builds the screen on them.
 */
import type { Point, Quote, ReviewResult } from "./index";
import { SAMPLES } from "./samples";

const VAGUE = SAMPLES[0].text;
const BAKERY = SAMPLES[1].text;

function quoteIn(original: string, text: string): Quote {
  const start = original.indexOf(text);
  if (start < 0) throw new Error(`Not in the message: ${text}`);
  return { text, start, end: start + text.length };
}

const STATED = "Stated in the client's own words.";
const ABSENT = "Not mentioned in the message.";
const LOOK_WHY = "People can picture this differently.";
const DATE_WHY = "No exact date given.";
const SIZE_WHY = "No exact number or list given.";
const BUDGET_WHY = "No exact amount given.";
const CAN_WAIT =
  "Who approves the work, revision rounds, who owns the files and accounts, and support after launch: to be confirmed";

function missing(
  id: string,
  category: Point["category"],
  decision: Point["decision"],
  title: string,
): Point {
  return { id, label: "missing", category, decision, title, reason: ABSENT, quote: null, exclusion: false };
}

export const EXPECTED_VAGUE: ReviewResult = {
  mode: "full",
  notice: null,
  original: VAGUE,
  projectType: "website",
  summary: { confirmed: 1, unclear: 2, missing: 6 },
  receipt: { proposed: 3, verified: 3, rejected: [], downgraded: [] },
  points: [
    { id: "p1", label: "confirmed", category: "deliverables", decision: "deliverable", title: "Website", reason: STATED, quote: quoteIn(VAGUE, "website"), exclusion: false },
    { id: "p2", label: "unclear", category: "dates", decision: "deadline", title: "Deadline", reason: DATE_WHY, quote: quoteIn(VAGUE, "quickly"), exclusion: false },
    { id: "p3", label: "unclear", category: "look", decision: "look", title: "Look and feel", reason: LOOK_WHY, quote: quoteIn(VAGUE, "modern"), exclusion: false },
    missing("p4", "features", "purpose", "What it must do"),
    missing("p5", "deliverables", "size", "Which pages are needed"),
    missing("p6", "responsibilities", "content", "Who supplies the text, photos and logo"),
    missing("p7", "deliverables", "done", "Definition of done"),
    missing("p8", "constraints", "budget", "Budget"),
    missing("p9", "responsibilities", "hosting", "Domain and hosting"),
  ],
  brief: [
    { id: "deliverables", heading: "Deliverables", lines: [{ id: "deliverables-1", text: "Website", source: "client", quote: "website" }] },
    { id: "purpose", heading: "Purpose and features", lines: [{ id: "purpose-1", text: "To be confirmed", source: "tbc", quote: null }] },
    { id: "size", heading: "Size", lines: [{ id: "size-1", text: "To be confirmed", source: "tbc", quote: null }] },
    { id: "deadline", heading: "Deadline", lines: [{ id: "deadline-1", text: 'To be confirmed. The client said "quickly".', source: "tbc", quote: "quickly" }] },
    {
      id: "responsibilities",
      heading: "Responsibilities",
      lines: [
        { id: "responsibilities-1", text: "Who supplies the text, photos and logo: to be confirmed", source: "tbc", quote: null },
        { id: "responsibilities-2", text: "Domain and hosting: to be confirmed", source: "tbc", quote: null },
      ],
    },
    { id: "done", heading: "Done when", lines: [{ id: "done-1", text: "To be confirmed", source: "tbc", quote: null }] },
    { id: "look", heading: "Look and feel", lines: [{ id: "look-1", text: 'To be confirmed. The client said "modern".', source: "tbc", quote: "modern" }] },
    { id: "budget", heading: "Budget", lines: [{ id: "budget-1", text: "To be confirmed", source: "tbc", quote: null }] },
    { id: "exclusions", heading: "Not included", lines: [{ id: "exclusions-1", text: "None stated", source: "none", quote: null }] },
    { id: "canwait", heading: "Can wait", lines: [{ id: "canwait-1", text: CAN_WAIT, source: "tbc", quote: null }] },
  ],
  checklist: [{ id: "c1", text: "Website (pages to be confirmed)", quote: "website" }],
  questions: [
    { id: "q1", text: "What should the website do for you: show your work, bring in enquiries, sell online, or something else?", decisions: ["purpose"] },
    { id: "q2", text: "Which pages do you need? A list of page names is enough.", decisions: ["size"] },
    { id: "q3", text: 'You said "quickly". What date do you need it by, and is that date fixed?', decisions: ["deadline"] },
    { id: "q4", text: "Who will provide the text, photos and logo?", decisions: ["content"] },
    { id: "q5", text: "What needs to be true for you to call it finished?", decisions: ["done"] },
    { id: "q6", text: 'You said "modern". What do you mean by that? Links to two or three examples you like would help.', decisions: ["look"] },
    { id: "q7", text: "What budget range do you have in mind?", decisions: ["budget"] },
  ],
  moreQuestions: [
    { id: "q8", text: "Do you already have a domain name and hosting?", decisions: ["hosting"] },
  ],
};

export const EXPECTED_BAKERY: ReviewResult = {
  mode: "full",
  notice: null,
  original: BAKERY,
  projectType: "website",
  summary: { confirmed: 4, unclear: 4, missing: 6 },
  receipt: {
    proposed: 9,
    verified: 8,
    rejected: [{ title: "Home delivery", quote: "home delivery", reason: "These words are not in the message." }],
    downgraded: [],
  },
  points: [
    { id: "p1", label: "confirmed", category: "deliverables", decision: "deliverable", title: "Website for a bakery", reason: STATED, quote: quoteIn(BAKERY, "website for my bakery"), exclusion: false },
    { id: "p2", label: "confirmed", category: "features", decision: "purpose", title: "Online ordering", reason: STATED, quote: quoteIn(BAKERY, "online ordering"), exclusion: false },
    { id: "p3", label: "confirmed", category: "responsibilities", decision: "content", title: "Client supplies the photos", reason: STATED, quote: quoteIn(BAKERY, "I'll send the photos"), exclusion: false },
    { id: "p4", label: "confirmed", category: "deliverables", decision: "other", title: "Business name", reason: STATED, quote: quoteIn(BAKERY, "Sweet Crumbs"), exclusion: false },
    { id: "p5", label: "unclear", category: "deliverables", decision: "size", title: "Number of pages", reason: SIZE_WHY, quote: quoteIn(BAKERY, "About 5 pages"), exclusion: false },
    { id: "p6", label: "unclear", category: "dates", decision: "deadline", title: "Deadline", reason: DATE_WHY, quote: quoteIn(BAKERY, "before Diwali"), exclusion: false },
    { id: "p7", label: "unclear", category: "look", decision: "look", title: "Look and feel", reason: LOOK_WHY, quote: quoteIn(BAKERY, "simple and modern like the big cafe chains"), exclusion: false },
    { id: "p8", label: "unclear", category: "constraints", decision: "budget", title: "Budget", reason: BUDGET_WHY, quote: quoteIn(BAKERY, "budget is flexible"), exclusion: false },
    missing("p9", "features", "ordering-payment", "How customers pay for online orders"),
    missing("p10", "features", "ordering-delivery", "Delivery or pickup"),
    missing("p11", "responsibilities", "ordering-upkeep", "Who keeps items and prices up to date"),
    missing("p12", "responsibilities", "content", "Who supplies the text and logo"),
    missing("p13", "deliverables", "done", "Definition of done"),
    missing("p14", "responsibilities", "hosting", "Domain and hosting"),
  ],
  brief: [
    { id: "deliverables", heading: "Deliverables", lines: [{ id: "deliverables-1", text: "Website for a bakery", source: "client", quote: "website for my bakery" }] },
    {
      id: "purpose",
      heading: "Purpose and features",
      lines: [
        { id: "purpose-1", text: "Online ordering", source: "client", quote: "online ordering" },
        { id: "purpose-2", text: "How customers pay for online orders: to be confirmed", source: "tbc", quote: null },
        { id: "purpose-3", text: "Delivery or pickup: to be confirmed", source: "tbc", quote: null },
      ],
    },
    { id: "size", heading: "Size", lines: [{ id: "size-1", text: 'To be confirmed. The client said "About 5 pages".', source: "tbc", quote: "About 5 pages" }] },
    { id: "deadline", heading: "Deadline", lines: [{ id: "deadline-1", text: 'To be confirmed. The client said "before Diwali".', source: "tbc", quote: "before Diwali" }] },
    {
      id: "responsibilities",
      heading: "Responsibilities",
      lines: [
        { id: "responsibilities-1", text: "Client supplies the photos", source: "client", quote: "I'll send the photos" },
        { id: "responsibilities-2", text: "Who keeps items and prices up to date: to be confirmed", source: "tbc", quote: null },
        { id: "responsibilities-3", text: "Who supplies the text and logo: to be confirmed", source: "tbc", quote: null },
        { id: "responsibilities-4", text: "Domain and hosting: to be confirmed", source: "tbc", quote: null },
      ],
    },
    { id: "done", heading: "Done when", lines: [{ id: "done-1", text: "To be confirmed", source: "tbc", quote: null }] },
    { id: "look", heading: "Look and feel", lines: [{ id: "look-1", text: 'To be confirmed. The client said "simple and modern like the big cafe chains".', source: "tbc", quote: "simple and modern like the big cafe chains" }] },
    { id: "budget", heading: "Budget", lines: [{ id: "budget-1", text: 'To be confirmed. The client said "budget is flexible".', source: "tbc", quote: "budget is flexible" }] },
    { id: "exclusions", heading: "Not included", lines: [{ id: "exclusions-1", text: "None stated", source: "none", quote: null }] },
    { id: "other", heading: "Other details", lines: [{ id: "other-1", text: "Business name", source: "client", quote: "Sweet Crumbs" }] },
    { id: "canwait", heading: "Can wait", lines: [{ id: "canwait-1", text: CAN_WAIT, source: "tbc", quote: null }] },
  ],
  checklist: [
    { id: "c1", text: "Website for a bakery (pages to be confirmed)", quote: "website for my bakery" },
    { id: "c2", text: "Online ordering (payment and delivery or pickup to be confirmed)", quote: "online ordering" },
  ],
  questions: [
    { id: "q1", text: "For online ordering, should customers pay online, pay when they get the order, or something else? And will you deliver, offer pickup, or both?", decisions: ["ordering-payment", "ordering-delivery"] },
    { id: "q2", text: "Who will keep the items and prices up to date after launch?", decisions: ["ordering-upkeep"] },
    { id: "q3", text: 'You said "About 5 pages". Which pages do you need? A list of page names is enough.', decisions: ["size"] },
    { id: "q4", text: 'You said "before Diwali". What date do you need it by, and is that date fixed?', decisions: ["deadline"] },
    { id: "q5", text: 'You said "I\'ll send the photos". Who will provide the text and logo?', decisions: ["content"] },
    { id: "q6", text: "What needs to be true for you to call it finished?", decisions: ["done"] },
    { id: "q7", text: 'You said "simple and modern like the big cafe chains". What do you mean by that? Links to two or three examples you like would help.', decisions: ["look"] },
  ],
  moreQuestions: [
    { id: "q8", text: 'You said "budget is flexible". What budget range do you have in mind?', decisions: ["budget"] },
    { id: "q9", text: "Do you already have a domain name and hosting?", decisions: ["hosting"] },
  ],
};
