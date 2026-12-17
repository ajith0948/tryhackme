import { describe, expect, test } from "vitest";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "../../../src/contract/expected";
import { recapText } from "../../../src/lib/copy-text";
import { createDraft, draftReducer } from "../../../src/lib/draft";

describe("recapText: the confirm-back recap", () => {
  test("lists only what the client confirmed, names what is still open, and asks for YES", () => {
    const text = recapText(createDraft(EXPECTED_BAKERY));
    expect(text).toContain("here is what we have agreed");
    expect(text).toContain("- Deliverables: Website for a bakery");
    expect(text).toContain("Online ordering");
    expect(text).toContain('Client supplies the photos ("I\'ll send the photos")');
    expect(text).toContain('Business name ("Sweet Crumbs")');
    // Unclear words never appear as agreed.
    expect(text).not.toContain("before Diwali");
    expect(text).not.toContain("budget is flexible");
    expect(text).toMatch(/Still to decide later: .*deadline.*budget/);
    expect(text).not.toContain("can wait");
    expect(text.endsWith("Please reply YES if this is all correct, or tell me what to change.")).toBe(true);
  });

  test("the user's own lines are marked, so the client knows to check them", () => {
    const draft = draftReducer(createDraft(EXPECTED_BAKERY), { type: "addLine", list: "deadline", id: "x", text: "1 November 2026" });
    expect(recapText(draft)).toContain("- Deadline: 1 November 2026 (added by us, please confirm)");
  });

  test("nothing confirmed: no recap", () => {
    const draft = createDraft(EXPECTED_VAGUE);
    const none = { ...draft, brief: draft.brief.map((f) => ({ ...f, lines: f.lines.filter((l) => l.source !== "client") })) };
    expect(recapText(none)).toBe("");
  });
});
