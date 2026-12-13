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
  type FollowUp,
} from "./decisions";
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
  const hostingNamed = HOSTING_ITEMS.filter((item) =>
    confirmedOf("hosting").some((p) => item.mentions.test(quoteText(p))),
  );
  const hostingLeft =
    hostingNamed.length === 1 && type === "website" ? HOSTING_ITEMS.find((item) => item !== hostingNamed[0]) : undefined;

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
    if (d === "hosting" && hostingLeft) return true;
    return applies(d) && !settled(d) && unclearOf(d).length === 0;
  };

  /** Still needs an answer from the client. */
  const open = (d: DecisionId) => !turnedOff(d) && !settled(d) && (unclearOf(d).length > 0 || applies(d));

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

function buildChecklist(s: Study): ChecklistItem[] {
  const firstDeliverable = s.confirmedOf("deliverable")[0];
  return s.confirmed
    .filter((p) => p.decision === "deliverable" || p.decision === "purpose")
    .filter((p) => p.category === "deliverables" || p.category === "features")
    .map((p, i) => {
      const names: string[] = [];
      if (p === firstDeliverable && !s.settled("size")) names.push(s.type === "website" ? "pages" : "size");
      for (const [followUp, name] of Object.entries(CHECKLIST_NAMES) as [FollowUp, string][]) {
        if (mentionsTrigger(followUp, p) && s.open(followUp) && !names.includes(name)) names.push(name);
      }
      const bracket = names.length > 0 ? ` (${listed(names)} to be confirmed)` : "";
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

export function buildResult(input: {
  original: string;
  mode: "full" | "quick";
  notice: string | null;
  receipt: Receipt | null;
  /** Confirmed and Unclear, in any order. */
  points: Point[];
}): ReviewResult {
  const { original, mode, notice, receipt } = input;
  const s = study(original, asFeatures(input.points));
  const missing = missingPoints(s, mode);

  const confirmed = [...s.confirmed, ...s.exclusions].sort(inOrder);
  const points = [...confirmed, ...s.unclear, ...missing].map((p, i) => ({ ...p, id: `p${i + 1}` }));
  const questions = DECISION_IDS.flatMap((d) => questionsFor(s, d)).map((q, i) => ({ id: `q${i + 1}`, ...q }));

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
  };
}
