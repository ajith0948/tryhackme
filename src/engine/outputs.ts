/**
 * Find what is missing, then build the brief, checklist and questions from templates
 * (RULES.md sections 9 to 13). The AI writes none of this.
 */
import {
  BRIEF_FIELD_IDS,
  DECISION_IDS,
  MAX_QUESTIONS,
  type BriefField,
  type BriefFieldId,
  type BriefLine,
  type ChecklistItem,
  type DecisionId,
  type Point,
  type Proposal,
  type Question,
  type Receipt,
  type ReviewResult,
} from "@/contract";
import {
  ALL_CONTENT,
  ANSWERS,
  ASK_LOGO_SIZE,
  ASK_LOGO_USE,
  ASK_MISSING,
  ASK_ORDERING,
  ASK_UNCLEAR,
  CAN_WAIT,
  CHECKLIST_NAMES,
  CONTENT_ITEMS,
  DECISIONS,
  HEADINGS,
  HOSTING_ITEMS,
  LOGO,
  OTHER_DELIVERABLE,
  TRIGGERS,
  TURNED_OFF_BY,
  WEBSITE,
  WEBSITE_FOR_SURE,
  WEBSITE_SIZE_TITLE,
  hasDomainName,
  type FollowUp,
} from "./decisions";
import { isList } from "./check";
import { clauseSignal } from "./clauses";
import { maskContacts, splitSentences } from "./text";

const ABSENT = "Not mentioned in the message.";
const ABSENT_QUICK = "No matching words found. It may be stated in other words.";
const NO_PAGE_LIST = "No full list of pages given.";

const isFollowUp = (d: DecisionId): d is FollowUp => d in TRIGGERS;
/**
 * An Unclear point of these gets its line and question even when another point settles the decision,
 * unless it is a budget remark the Confirmed amount answers (see `answered` in `study`).
 */
const ALWAYS_SHOWN = new Set<DecisionId>(["deliverable", "budget"]);

/** The client's words as shown inside our sentences: a line break must not break the sentence. */
const oneLine = (text: string) => text.replace(/\s+/g, " ");
const quoteText = (p: Point) => p.quote?.text ?? "";
const position = (p: Point) => p.quote?.start ?? 0;

/** "a", "a and b" or "a, b and c". */
const listed = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const saidAll = (points: Point[]) => listed(points.map((p) => `"${oneLine(quoteText(p))}"`));

/** Checklist order, then position in the message. */
const inOrder = (a: Point, b: Point) =>
  DECISION_IDS.indexOf(a.decision) - DECISION_IDS.indexOf(b.decision) || position(a) - position(b);

export function guessProjectType(text: string, points: Point[]): "website" | "general" {
  const deliverables = points.filter((p) => p.decision === "deliverable" && !p.exclusion);
  const confirmed = deliverables.filter((p) => p.label === "confirmed");
  if (confirmed.length > 0) return confirmed.some((p) => WEBSITE.test(quoteText(p))) ? "website" : "general";
  if (deliverables.length > 0 && !deliverables.some((p) => WEBSITE.test(quoteText(p)))) return "general";

  // Nothing Confirmed: a website word counts only without a "no" or a choice next to it.
  let rest = maskContacts(text);
  for (const p of points) {
    if (p.label !== "confirmed" || !p.exclusion || !p.quote) continue;
    const { start, end } = p.quote;
    rest = rest.slice(0, start) + " ".repeat(end - start) + rest.slice(end);
  }
  const asked = [...rest.matchAll(new RegExp(WEBSITE_FOR_SURE.source, "giu"))].some((m) => {
    const signal = clauseSignal(rest, { text: m[0], start: m.index, end: m.index + m[0].length });
    return signal !== "negation" && signal !== "option";
  });
  return asked ? "website" : "general";
}

/** A follow-up point that only names the feature is about the feature, so it counts as `purpose`. */
function asFeatures(points: Point[]): Point[] {
  const sameWords = (a: Point, b: Point) => a.quote?.start === b.quote?.start && a.quote?.end === b.quote?.end;
  const result: Point[] = [];
  const named: Point[] = [];
  for (const point of points) {
    const { decision } = point;
    if (isFollowUp(decision) && !ANSWERS[decision].test(quoteText(point))) {
      named.push({ ...point, decision: "purpose", category: "features" });
    } else {
      result.push(point);
    }
  }
  const lower = (p: Point) => quoteText(p).toLowerCase();
  for (const point of named) {
    const alreadyThere = result.some(
      (other) =>
        other.decision === "purpose" &&
        (sameWords(other, point) || (!point.exclusion && !other.exclusion && lower(other).includes(lower(point)))),
    );
    if (!alreadyThere) result.push(point);
  }

  // An Unclear follow-up with no trigger would ask about ordering or bookings the client never mentioned.
  const triggered = (d: FollowUp) =>
    result.some((p) => p.label === "confirmed" && !p.exclusion && mentionsTrigger(d, p));
  return result.map((p) =>
    p.label === "unclear" && isFollowUp(p.decision) && !triggered(p.decision)
      ? { ...p, decision: "other" as const, category: "constraints" as const }
      : p,
  );
}

const mentionsTrigger = (d: FollowUp, p: Point) =>
  TRIGGERS[d].test(quoteText(p).replace(/\bin\s+order\s+to\b/gi, " "));

/** Everything the brief, checklist and questions need to know about the points. */
function study(original: string, points: Point[]) {
  const sorted = [...points].sort(inOrder);
  const confirmed = sorted.filter((p) => p.label === "confirmed" && !p.exclusion);
  const exclusions = sorted.filter((p) => p.label === "confirmed" && p.exclusion);
  const unclear = sorted.filter((p) => p.label === "unclear");
  const type = guessProjectType(original, points);

  const confirmedOf = (d: DecisionId) => confirmed.filter((p) => p.decision === d);
  const unclearOf = (d: DecisionId) => unclear.filter((p) => p.decision === d);
  const settled = (d: DecisionId) => confirmedOf(d).length > 0;

  /**
   * A vague budget remark is answered by a Confirmed amount in a later sentence ("budget is flexible", then the
   * client's reply says "30,000 rupees"). One in the same sentence ("Our flexible budget is 30,000") or after the
   * amount ("30,000, but flexible") is not. It stays Unclear in the list either way.
   */
  const sentenceStarts = splitSentences(original).map((s) => s.start);
  const sentenceOf = (at: number) => sentenceStarts.filter((start) => start <= at).length;
  const answered = (p: Point) =>
    p.decision === "budget" &&
    p.quote !== null &&
    confirmedOf("budget").some((c) => c.quote !== null && sentenceOf(p.quote!.start) < sentenceOf(c.quote.start));
  /** The Unclear points that still get a brief line and a question. */
  const askedOf = (d: DecisionId) => unclearOf(d).filter((p) => !answered(p));

  // With nothing Confirmed (the AI unsure or away), go by what was mentioned, if nothing else was.
  const delivered = confirmedOf("deliverable");
  const basis = delivered.length > 0 ? delivered : unclearOf("deliverable");
  const logoOnly =
    basis.length > 0 &&
    basis.every((p) => LOGO.test(quoteText(p)) && !OTHER_DELIVERABLE.test(quoteText(p))) &&
    (delivered.length > 0 || !OTHER_DELIVERABLE.test(original));
  const refusedLogo = exclusions.some((p) => p.decision === "deliverable" && LOGO.test(quoteText(p)));

  /** The client named a domain but not hosting, or the other way round. */
  // The words around a quote tell whether a domain name is the client's own or the hosting company's.
  const justBefore = (p: Point) => original.slice(Math.max(0, position(p) - 80), position(p));
  const justAfter = (p: Point) => original.slice(p.quote?.end ?? 0, (p.quote?.end ?? 0) + 40);
  const hostingNamed = HOSTING_ITEMS.filter((item) =>
    confirmedOf("hosting").some((p) => item.mentions(quoteText(p), justBefore(p), justAfter(p))),
  );
  const hostingLeft =
    hostingNamed.length === 1 && type === "website" ? HOSTING_ITEMS.find((item) => item !== hostingNamed[0]) : undefined;
  /**
   * The Confirmed hosting points only give names that may be the hosting company's ("hostinger.in"): ask both.
   * An answer without a name ("Yes, we have both", "My nephew will handle it") settles it.
   */
  const hostingUnclear =
    type === "website" &&
    hostingNamed.length === 0 &&
    confirmedOf("hosting").length > 0 &&
    confirmedOf("hosting").every((p) => hasDomainName(quoteText(p)));

  const turnedOff = (d: DecisionId) => {
    const mentions = TURNED_OFF_BY[d];
    return mentions !== undefined && exclusions.some((p) => mentions.test(quoteText(p)));
  };
  const applies = (d: DecisionId) => {
    if (d === "other" || turnedOff(d)) return false;
    if (d === "hosting") return type === "website";
    return isFollowUp(d) ? confirmed.some((p) => mentionsTrigger(d, p)) : true;
  };

  /** What the client may still have to supply. */
  const items = logoOnly
    ? []
    : CONTENT_ITEMS.filter(([name, mentions]) => {
        const supplied = confirmedOf("content").some(
          (p) => mentions.test(quoteText(p)) || ALL_CONTENT.test(quoteText(p)),
        );
        const notOurs = name === "logo" && (refusedLogo || delivered.some((p) => mentions.test(quoteText(p))));
        return !supplied && !notOurs;
      }).map(([name]) => name);

  const isMissing = (d: DecisionId) => {
    if (d === "content") return items.length > 0;
    if (d === "hosting" && (hostingLeft || hostingUnclear)) return true;
    return applies(d) && !settled(d) && unclearOf(d).length === 0;
  };

  /** Still needs an answer from the client. */
  const open = (d: DecisionId) =>
    !turnedOff(d) && (d === "hosting" && hostingUnclear ? true : !settled(d) && (unclearOf(d).length > 0 || applies(d)));

  return { type, logoOnly, hostingLeft, confirmed, exclusions, unclear, confirmedOf, askedOf, settled, items, isMissing, open };
}

type Study = ReturnType<typeof study>;

function missingPoints(s: Study, mode: "full" | "quick"): Point[] {
  const absent = mode === "quick" ? ABSENT_QUICK : ABSENT;
  const mentionsPage = s.confirmed.some((p) => /\bpages?\b/i.test(quoteText(p)));
  return DECISION_IDS.filter(s.isMissing).map((decision) => {
    let { title } = DECISIONS[decision];
    if (decision === "content") title = `Who supplies the ${listed(s.items)}`;
    if (decision === "size" && s.type === "website") title = WEBSITE_SIZE_TITLE;
    if (decision === "hosting" && s.hostingLeft) title = s.hostingLeft.title;
    return {
      id: "",
      label: "missing",
      category: DECISIONS[decision].category,
      decision,
      title,
      reason: decision === "size" && mentionsPage ? NO_PAGE_LIST : absent,
      quote: null,
      exclusion: false,
    };
  });
}

type Line = Omit<BriefLine, "id">;

const clientLine = (p: Point): Line => ({ text: p.title, source: "client", quote: quoteText(p) });
const tbcLine = (points: Point[]): Line => ({
  text: `To be confirmed. The client said ${saidAll(points)}.`,
  source: "tbc",
  quote: quoteText(points[0]),
});

function buildBrief(s: Study, missing: Point[]): BriefField[] {
  const linesOf = (field: BriefFieldId): Line[] => {
    if (field === "canwait") return [{ text: CAN_WAIT, source: "tbc", quote: null }];
    if (field === "exclusions") {
      return s.exclusions.length > 0
        ? s.exclusions.map(clientLine)
        : [{ text: "None stated", source: "none", quote: null }];
    }
    const decisions = DECISION_IDS.filter((d) => DECISIONS[d].field === field);
    const stated = decisions.flatMap((d) => s.confirmedOf(d).map(clientLine));
    const open = decisions.flatMap((d) => {
      const lines: Line[] = [];
      const unclear = s.askedOf(d);
      if (d === "purpose" || d === "other") lines.push(...unclear.map((p) => tbcLine([p])));
      else if (unclear.length > 0 && (!s.settled(d) || ALWAYS_SHOWN.has(d))) lines.push(tbcLine(unclear));
      for (const point of missing.filter((p) => p.decision === d)) {
        const named = field === "responsibilities" || (field === "purpose" && d !== "purpose");
        const text = named ? `${point.title}: to be confirmed` : "To be confirmed";
        lines.push({ text, source: "tbc", quote: null });
      }
      return lines;
    });
    return [...stated, ...open];
  };

  return BRIEF_FIELD_IDS.flatMap((id) => {
    const lines = linesOf(id).map((line, i) => ({ id: `${id}-${i + 1}`, ...line }));
    return lines.length > 0 ? [{ id, heading: HEADINGS[id], lines }] : [];
  });
}

/** The page names in a Confirmed size quote: "Home, Menu and Contact" or "5 pages: Home, Menu and Contact". */
function pageNames(quote: string): string | null {
  const text = oneLine(quote).trim();
  const split = /\s*:\s*|\s+[-–—]\s+|\s*\((?=[^()]*\)$)/u.exec(text);
  const tail = split ? text.slice(split.index + split[0].length).replace(/\)$/, "") : "";
  if (tail && isList(tail)) return tail;
  return isList(text) ? text : null;
}

/** What a Confirmed answer adds to a checklist item: the client's own short words, else its checked title. */
const shortAnswer = (p: Point) => (oneLine(quoteText(p)).split(" ").length <= 6 ? oneLine(quoteText(p)) : p.title);

/**
 * Every word in the checklist comes from a Confirmed point: its title, or the client's words in an answer.
 * A follow-up that is still open shows "to be confirmed", and once it is answered the answer takes its place.
 */
function buildChecklist(s: Study): ChecklistItem[] {
  // Pages belong to the website, even when the client names a logo first.
  const deliverables = s.confirmedOf("deliverable");
  const website = s.type === "website" ? deliverables.find((p) => WEBSITE.test(quoteText(p))) : undefined;
  const sized = website ?? deliverables[0];
  const pages =s.type === "website" ? s.confirmedOf("size").map((p) => pageNames(quoteText(p))).find(Boolean) : null;
  return s.confirmed
    .filter((p) => p.decision === "deliverable" || p.decision === "purpose")
    .map((p, i) => {
      const names: string[] = [];
      const known: string[] = [];
      if (p === sized && !s.settled("size")) names.push(s.type === "website" ? "pages" : "size");
      if (p === sized && pages) known.push(pages);
      for (const [followUp, name] of Object.entries(CHECKLIST_NAMES) as [FollowUp, string][]) {
        if (!mentionsTrigger(followUp, p)) continue;
        if (s.open(followUp)) {
          if (!names.includes(name)) names.push(name);
        } else {
          known.push(...s.confirmedOf(followUp).map(shortAnswer));
        }
      }
      const unique = known.filter((k, at) => known.findIndex((o) => o.toLowerCase() === k.toLowerCase()) === at);
      const parts = [unique.join(", "), names.length > 0 ? `${listed(names)} to be confirmed` : ""].filter(Boolean);
      const bracket = parts.length > 0 ? ` (${parts.join("; ")})` : "";
      return { id: `c${i + 1}`, text: `${p.title}${bracket}`, quote: quoteText(p) };
    });
}

type Ask = Omit<Question, "id">;

function questionsFor(s: Study, d: DecisionId): Ask[] {
  const ask = (text: string): Ask => ({ text, decisions: [d] });
  const youSaid = (points: Point[], then: string) => ask(`You said ${saidAll(points)}. ${then}`);
  const unclear = s.askedOf(d);

  switch (d) {
    // Ordering payment and delivery are asked as one question.
    case "ordering-delivery":
      return [];
    case "ordering-payment": {
      const open = (["ordering-payment", "ordering-delivery"] as const).filter(s.open);
      if (open.length === 2) return [{ text: ASK_ORDERING, decisions: [...open] }];
      return open.map((half) => ({ text: ASK_MISSING[half][s.type], decisions: [half] }));
    }
    case "content": {
      if (s.items.length === 0) return [];
      const said = [...s.confirmedOf(d), ...unclear].sort(inOrder);
      const who = `Who will provide the ${listed(s.items)}?`;
      return [said.length > 0 ? youSaid(said, who) : ask(who)];
    }
    // Each Unclear feature is its own yes or no.
    case "purpose":
      if (unclear.length > 0) return unclear.map((p) => youSaid([p], ASK_UNCLEAR.purpose![s.type]));
      if (!s.isMissing(d)) return [];
      return [ask(s.logoOnly ? ASK_LOGO_USE : ASK_MISSING.purpose[s.type])];
    // "Other" holds unrelated details, so a Confirmed one does not answer an Unclear one.
    case "other":
      return unclear.length > 0 ? [youSaid(unclear, ASK_UNCLEAR.other![s.type])] : [];
    default: {
      // A second, unsure deliverable or budget remark is still asked about.
      if (s.settled(d) && unclear.length > 0 && ALWAYS_SHOWN.has(d)) {
        const then = d === "deliverable" ? ASK_UNCLEAR.purpose : ASK_UNCLEAR[d];
        return [youSaid(unclear, then![s.type])];
      }
      if (d === "hosting" && s.hostingLeft) return [ask(s.hostingLeft.question)];
      if (!s.open(d)) return [];
      const then = ASK_UNCLEAR[d]?.[s.type];
      if (unclear.length > 0 && then) return [youSaid(unclear, then)];
      if (d === "size" && s.logoOnly) return [ask(ASK_LOGO_SIZE)];
      return [ask(ASK_MISSING[d][s.type])];
    }
  }
}

const ONLY_YOU_SAID = "Only you mentioned this. The client has not confirmed it.";

/** "I suggested "5 pages". " before a question about a decision the freelancer suggested something for. */
export const suggestedPrefix = (quotes: string[]) => `I suggested ${listed(quotes.map((q) => `"${oneLine(q)}"`))}. `;

export function buildResult(input: {
  original: string;
  /**
   * Round 3, pasted chats: the same text with everyone but the client blanked out (same length). The brief and the
   * questions are worked out from this. Defaults to `original`.
   */
  read?: string;
  mode: "full" | "quick";
  notice: string | null;
  receipt: Receipt | null;
  /** Confirmed and Unclear, in any order. */
  points: Point[];
  /** Round 3, pasted chats only. Set `chat` and `proposals` together. */
  chat?: { client: string; speakers: string[] };
  /** The freelancer's suggestions, checked against the freelancer's own words. Their `settled` is worked out here. */
  proposals?: Omit<Proposal, "id" | "settled">[];
}): ReviewResult {
  const { original, mode, notice, receipt } = input;
  const s = study(input.read ?? original, asFeatures(input.points));
  const missing = missingPoints(s, mode);

  const confirmed = [...s.confirmed, ...s.exclusions].sort(inOrder);
  const proposals: Proposal[] | undefined = input.proposals
    ?.slice()
    .sort((a, b) => a.quote.start - b.quote.start)
    .map((p, i) => ({ ...p, id: `s${i + 1}`, settled: s.settled(p.decision) }));

  // In a chat, a Missing decision that only the freelancer talked about says so.
  const onlyYou = new Set((proposals ?? []).filter((p) => !p.settled).map((p) => p.decision));
  const missingShown = missing.map((p) => (onlyYou.has(p.decision) ? { ...p, reason: ONLY_YOU_SAID } : p));
  const points = [...confirmed, ...s.unclear, ...missingShown].map((p, i) => ({ ...p, id: `p${i + 1}` }));

  // A question about a decision the freelancer suggested something for says what they suggested, once.
  const prefixed = new Set<DecisionId>();
  const withSuggestion = (q: Ask): Ask => {
    const open = (proposals ?? []).filter((p) => !p.settled && q.decisions.includes(p.decision) && !prefixed.has(p.decision));
    if (open.length === 0) return q;
    for (const p of open) prefixed.add(p.decision);
    return { ...q, text: suggestedPrefix(open.map((p) => p.quote.text)) + q.text };
  };
  const questions = DECISION_IDS.flatMap((d) => questionsFor(s, d))
    .map(withSuggestion)
    .map((q, i) => ({ id: `q${i + 1}`, ...q }));

  return {
    mode,
    notice,
    original,
    projectType: s.type,
    summary: { confirmed: confirmed.length, unclear: s.unclear.length, missing: missing.length },
    receipt,
    points,
    brief: buildBrief(s, missing),
    checklist: buildChecklist(s),
    questions: questions.slice(0, MAX_QUESTIONS),
    moreQuestions: questions.slice(MAX_QUESTIONS),
    ...(input.chat && proposals ? { chat: input.chat, proposals } : {}),
  };
}
