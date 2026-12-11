/** The decision checklist and its questions (RULES.md sections 9 and 13). Tables only. */
import type { BriefFieldId, Category, DecisionId } from "@/contract";

export type ProjectType = "website" | "general";
export type FollowUp =
  | "ordering-payment"
  | "ordering-delivery"
  | "ordering-upkeep"
  | "booking-payment"
  | "booking-timetable"
  | "login-who"
  | "blog-who";

interface Decision {
  category: Category;
  /** The title of its Missing point. "content" and "size" are filled in when built. */
  title: string;
  field: BriefFieldId;
}

export const DECISIONS: Record<DecisionId, Decision> = {
  deliverable: { category: "deliverables", title: "What is being delivered", field: "deliverables" },
  purpose: { category: "features", title: "What it must do", field: "purpose" },
  "ordering-payment": { category: "features", title: "How customers pay for online orders", field: "purpose" },
  "ordering-delivery": { category: "features", title: "Delivery or pickup", field: "purpose" },
  "ordering-upkeep": { category: "responsibilities", title: "Who keeps items and prices up to date", field: "responsibilities" },
  "booking-payment": { category: "features", title: "Whether bookings are paid online", field: "purpose" },
  "booking-timetable": { category: "responsibilities", title: "Who keeps the booking times up to date", field: "responsibilities" },
  "login-who": { category: "features", title: "Who can sign up", field: "purpose" },
  "blog-who": { category: "responsibilities", title: "Who writes the blog posts", field: "responsibilities" },
  size: { category: "deliverables", title: "How many are needed", field: "size" },
  deadline: { category: "dates", title: "Deadline", field: "deadline" },
  content: { category: "responsibilities", title: "Who supplies the content", field: "responsibilities" },
  done: { category: "deliverables", title: "Definition of done", field: "done" },
  look: { category: "look", title: "Look and feel", field: "look" },
  budget: { category: "constraints", title: "Budget", field: "budget" },
  hosting: { category: "responsibilities", title: "Domain and hosting", field: "responsibilities" },
  other: { category: "constraints", title: "Other details", field: "other" },
};

export const WEBSITE_SIZE_TITLE = "Which pages are needed";

export const HEADINGS: Record<BriefFieldId, string> = {
  deliverables: "Deliverables",
  purpose: "Purpose and features",
  size: "Size",
  deadline: "Deadline",
  responsibilities: "Responsibilities",
  done: "Done when",
  look: "Look and feel",
  budget: "Budget",
  exclusions: "Not included",
  other: "Other details",
  canwait: "Can wait",
};

export const CAN_WAIT =
  "Who approves the work, revision rounds, who owns the files and accounts, and support after launch: to be confirmed";

/** Whole words. Endings are written out in each pattern. */
export const wholeWords = (alternatives: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "iu");

const ORDERING = wholeWords(
  "(?:order|cart|checkout)(?:s|ed|ing)?|sell(?:s|ing)?\\s+online|online\\s+(?:store|shop)s?|e-?commerce",
);
const BOOKING = wholeWords("(?:booking|appointment|reservation)s?|book\\s+(?:online|slots?)|book\\s+a");
const LOGIN = wholeWords("(?:log\\s?in|sign\\s?up|membership)s?");
const BLOG = wholeWords("blog(?:s|ging)?");

/** A follow-up applies when a Confirmed, non-exclusion quote has its trigger. */
export const TRIGGERS: Record<FollowUp, RegExp> = {
  "ordering-payment": ORDERING,
  "ordering-delivery": ORDERING,
  "ordering-upkeep": ORDERING,
  "booking-payment": BOOKING,
  "booking-timetable": BOOKING,
  "login-who": LOGIN,
  "blog-who": BLOG,
};

/** A Confirmed exclusion that mentions these turns the follow-up off. */
const PAY = wholeWords("pay(?:s|ing|ments?)?");
export const TURNED_OFF_BY: Partial<Record<DecisionId, RegExp>> = {
  "ordering-payment": PAY,
  "booking-payment": PAY,
  "ordering-delivery": wholeWords("deliver(?:y|ies|s|ing|ed)?"),
};

/** How a follow-up is named in a checklist bracket. Upkeep, timetable and blog are not named. */
export const CHECKLIST_NAMES: Partial<Record<FollowUp, string>> = {
  "ordering-payment": "payment",
  "ordering-delivery": "delivery or pickup",
  "booking-payment": "payment",
  "login-who": "who can sign up",
};

export const WEBSITE = wholeWords("(?:website|web[\\s-]+site|site|web[\\s-]*page|landing[\\s-]+page|online\\s+store)s?");

/** The three things a client may have to supply. */
export const CONTENT_ITEMS: [name: string, mentions: RegExp][] = [
  ["text", wholeWords("texts?|copy|words|writing")],
  ["photos", wholeWords("(?:photo|image|picture)s?")],
  ["logo", wholeWords("logos?")],
];
export const ALL_CONTENT = wholeWords("content|everything");

export const LOGO = wholeWords("logos?");
export const OTHER_DELIVERABLE = wholeWords("(?:website|site|page|app|brochure|poster|flyer|banner|video|menu|card)s?");

/** Questions for a decision with nothing said about it. */
export const ASK_MISSING: Record<Exclude<DecisionId, "content" | "other">, Record<ProjectType, string>> = (() => {
  const both = (text: string) => ({ website: text, general: text });
  return {
    deliverable: both("What exactly should be delivered: a website, an app, a logo, or something else?"),
    purpose: {
      website: "What should the website do for you: show your work, bring in enquiries, sell online, or something else?",
      general: "What is it for, and who will use it?",
    },
    "ordering-payment": both("For online ordering, should customers pay online, pay when they get the order, or something else?"),
    "ordering-delivery": both("For online ordering, will you deliver, offer pickup, or both?"),
    "ordering-upkeep": both("Who will keep the items and prices up to date after launch?"),
    "booking-payment": both("For bookings, should people pay online, pay in person, or something else?"),
    "booking-timetable": both("Who will keep the booking times up to date?"),
    "login-who": both("Who should be able to sign up and log in: customers, staff, or someone else?"),
    "blog-who": both("Who will write the blog posts?"),
    size: {
      website: "Which pages do you need? A list of page names is enough.",
      general: "How many do you need: screens, pages, designs or files?",
    },
    deadline: both("What date do you need it by, and is that date fixed?"),
    done: both("What needs to be true for you to call it finished?"),
    look: both("Do you have a look in mind? Links to two or three examples you like would help."),
    budget: both("What budget range do you have in mind?"),
    hosting: both("Do you already have a domain name and hosting?"),
  };
})();

export const ASK_ORDERING =
  "For online ordering, should customers pay online, pay when they get the order, or something else? And will you deliver, offer pickup, or both?";
export const ASK_LOGO_USE = "Where will the logo be used?";
export const ASK_LOGO_SIZE = "How many logo options or files do you need?";

/** What follows `You said "...". ` for an Unclear decision. Follow-ups use their Missing question. */
export const ASK_UNCLEAR: Partial<Record<DecisionId, Record<ProjectType, string>>> = (() => {
  const both = (text: string) => ({ website: text, general: text });
  return {
    deliverable: both("What exactly should be delivered?"),
    purpose: both("Should that be part of this project: yes, no, or later?"),
    size: {
      website: "Which pages do you need? A list of page names is enough.",
      general: "How many exactly do you need?",
    },
    deadline: both("What date do you need it by, and is that date fixed?"),
    done: both("What needs to be true for you to call it finished?"),
    look: both("What do you mean by that? Links to two or three examples you like would help."),
    budget: both("What budget range do you have in mind?"),
    hosting: both("Do you already have a domain name and hosting?"),
    other: both("Can you tell me exactly what you need?"),
  };
})();
