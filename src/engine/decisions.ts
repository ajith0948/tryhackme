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

const UPKEEP = wholeWords("(?:updat|manag)(?:e|es|ed|ing)|maintain(?:s|ed|ing)?|up[\\s-]+to[\\s-]+date");

/**
 * A follow-up point must say something about that detail. "Maybe a blog" names the feature,
 * but not who writes it.
 */
export const ANSWERS: Record<FollowUp, RegExp> = {
  "ordering-payment": wholeWords("pay(?:s|ing|ments?)?|paid|cash|cod|upi|cards?|gpay|razorpay"),
  "ordering-delivery": wholeWords("deliver(?:y|ies|s|ed|ing)?|pick[\\s-]?up|courier|ship(?:s|ping)?|take[\\s-]?away"),
  "ordering-upkeep": UPKEEP,
  "booking-payment": wholeWords("pay(?:s|ing|ments?)?|paid|cash|upi|cards?|gpay|razorpay"),
  "booking-timetable": UPKEEP,
  "login-who": wholeWords("(?:customer|staff|admin|user|member|student|parent|teacher|owner)s?|everyone|anyone|only"),
  "blog-who": wholeWords("writ(?:e|es|er|ers|ing|ten)"),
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

const WEBSITE_WORDS = "website|web[\\s-]+site|web[\\s-]*page|landing[\\s-]+page|online\\s+store";
export const WEBSITE = wholeWords(`(?:${WEBSITE_WORDS}|site)s?`);
/** Without a bare "site", which may be a building site. For when the client's request is not Confirmed. */
export const WEBSITE_FOR_SURE = wholeWords(`(?:${WEBSITE_WORDS})s?`);

/**
 * A domain name such as "sweetcrumbs.in", "www.example.com" or "shop.co.in": names joined by dots, ending in a
 * known ending written in lowercase (no "i" flag where it is used). Not inside an email address, and not
 * "e.g.", "Rs. 500", "Next.js" or "hosting.In addition".
 */
const DOMAIN_ENDINGS =
  "com|net|org|in|co|io|ai|app|dev|info|biz|me|shop|store|online|site|website|xyz|tech|live|cafe|uk|us|ca|au|ae|sg|lk|nz|eu|edu|gov|ac";
const DOMAIN_NAME =
  "(?<![\\p{L}\\p{N}@.-])" +
  "(?:[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?\\.)+" +
  `(?:${DOMAIN_ENDINGS})(?![\\p{L}\\p{N}@-]|\\.[\\p{L}\\p{N}])`;

/** A word before a name that says the name is the client's own ("have sweetcrumbs.in", "our sweetcrumbs.in"). */
const OWN_DOMAIN_CUES = new Set([
  "have", "has", "had", "got", "own", "owns", "our", "ours", "my", "mine", "bought", "registered", "purchased",
  "domain", "domains",
]);
/** A word before a name that says the name is the hosting company ("hosting on hostinger.in"). */
const HOSTING_COMPANY_CUES = new Set([
  "host", "hosts", "hosting", "hosted", "server", "servers", "provider", "plan", "company",
  "on", "upon", "with", "from", "at", "via", "through", "using", "use", "uses", "used", "by",
]);
/** Right after a name, on the same line: "hostinger.in hosting", "hostinger.in for hosting", "a hostinger.in account". */
const HOSTING_COMPANY_AFTER =
  /^[^\S\r\n]+(?:(?:for|as)[^\S\r\n]+)?(?:(?:the|our|my|a)[^\S\r\n]+)?(?:web[^\S\r\n]*)?(?:hosting|host|servers?|provider|plan|account|package|subscription)(?![\p{L}\p{N}])/iu;
const WORD_BEFORE = /[\p{L}\p{N}]+/gu;
const HOSTING_WORDS = wholeWords("host(?:ing|ed)?|servers?");

/**
 * Judgement call: we ask when unsure. A domain name counts as the client's own only when the words just before
 * it say so (the cues above), and the words after it do not call it a hosting company. `lead` is the message from
 * the start of the sentence up to the name, `tail` what follows the name. Walking back from the name, the first cue
 * decides. "Our hosting is hostinger.in" meets "hosting" first, so that name is the hosting company, and a name with
 * no cue near it is not counted.
 */
function isOwnDomain(lead: string, tail: string): boolean {
  if (HOSTING_COMPANY_AFTER.test(tail)) return false;
  // A comma, colon, bracket or full stop ends the stretch of words that belong to the name.
  const stretch = lead.split(/[,;:()[\]\n\r!?]|\.\s/u).pop() ?? "";
  const words = (stretch.match(WORD_BEFORE) ?? []).map((w) => w.toLowerCase());
  // "hosting for sweetcrumbs.in": what is hosted is theirs. "We pay for hostinger.in" does not say that.
  if (words.at(-1) === "for" && HOSTING_WORDS.test(stretch)) return true;
  for (const w of words.slice(-4).reverse()) {
    if (OWN_DOMAIN_CUES.has(w)) return true;
    if (HOSTING_COMPANY_CUES.has(w)) return false;
  }
  return false;
}

/**
 * Does a Confirmed hosting quote hold the client's domain? The word "domain" says so, or a domain name that the
 * words around it call the client's own. `before` and `after` are the message just before and after the quote.
 */
function hasDomain(quote: string, before: string, after: string): boolean {
  if (wholeWords("domains?").test(quote)) return true;
  const sentenceLead = before.split(/[\n\r]|[.!?]\s/u).pop() ?? "";
  return [...quote.matchAll(new RegExp(DOMAIN_NAME, "gu"))].some((m) =>
    isOwnDomain(sentenceLead + quote.slice(0, m.index), quote.slice(m.index + m[0].length) + after),
  );
}

/** The quote holds a name such as "hostinger.in", whoever it belongs to. */
export const hasDomainName = (quote: string) => new RegExp(DOMAIN_NAME, "u").test(quote);

/** Asked one at a time when the client has only one of the two. */
export const HOSTING_ITEMS: {
  title: string;
  question: string;
  /** `before` and `after` are the message just before and after the quote. */
  mentions: (quote: string, before: string, after: string) => boolean;
}[] = [
  { title: "Domain name", question: "Do you already have a domain name?", mentions: hasDomain },
  { title: "Hosting", question: "Do you already have hosting?", mentions: (quote) => HOSTING_WORDS.test(quote) },
];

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
