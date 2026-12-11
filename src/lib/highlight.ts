import type { Category, Point } from "@/contract";

/** A piece of the client's message. `point` is set when this piece is highlighted. */
export interface Segment {
  text: string;
  point: Point | null;
}

/**
 * Cuts the original message into pieces: plain text and highlighted quotes.
 * Joined together, the pieces are always exactly the original.
 * When two quotes overlap, the one that starts first keeps its highlight (the longer one, if they
 * start together). The other still appears in the Review tab.
 */
export function buildSegments(original: string, points: Point[]): Segment[] {
  const quoted = points
    .filter((p) => p.quote !== null && p.quote.start >= 0 && p.quote.end > p.quote.start && p.quote.end <= original.length)
    .sort((a, b) => a.quote!.start - b.quote!.start || b.quote!.end - a.quote!.end);

  const segments: Segment[] = [];
  let done = 0;
  for (const point of quoted) {
    const { start, end } = point.quote!;
    if (start < done) continue;
    if (start > done) segments.push({ text: original.slice(done, start), point: null });
    segments.push({ text: original.slice(start, end), point });
    done = end;
  }
  if (done < original.length) segments.push({ text: original.slice(done), point: null });
  return segments;
}

const ALREADY_NEGATIVE = /^(no|not|don['’]t|without)\b/i;

/** "Not wanted: " for a point the client does not want, unless its title already says so. */
export function exclusionPrefix(point: Point): string {
  return point.exclusion && !ALREADY_NEGATIVE.test(point.title.trim()) ? "Not wanted: " : "";
}

export const CATEGORY_LABEL: Record<Category, string> = {
  deliverables: "Deliverable",
  features: "Feature",
  constraints: "Constraint",
  dates: "Date",
  responsibilities: "Responsibility",
  look: "Look",
};
