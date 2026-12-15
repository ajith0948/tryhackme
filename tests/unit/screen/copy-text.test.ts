import { describe, expect, test } from "vitest";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { briefText, checklistText, questionsText } from "@/lib/copy-text";
import { createDraft, draftReducer } from "@/lib/draft";

const start = createDraft(EXPECTED_VAGUE);

describe("briefText", () => {
  test("the brief shows its sources", () => {
    const text = briefText(start);
    expect(text.startsWith('PROJECT BRIEF\n\nDeliverables\n- Website ("website")\n\nPurpose and features\n- To be confirmed\n')).toBe(true);
    expect(text).toContain('- To be confirmed. The client said "quickly".');
  });

  test("a quote is added only to lines the client wrote", () => {
    const text = briefText(createDraft(EXPECTED_BAKERY));
    expect(text).toContain('Deliverables\n- Website for a bakery ("website for my bakery")');
    expect(text).toContain('- Online ordering ("online ordering")');
    expect(text).toContain("- How customers pay for online orders: to be confirmed\n");
    expect(text).toContain('- To be confirmed. The client said "About 5 pages".');
    // "To be confirmed" lines carry no extra quote in brackets.
    expect(text).not.toContain('to be confirmed ("');
  });

  test("the user's own words are always marked", () => {
    const added = draftReducer(start, { type: "addLine", list: "purpose", id: "n", text: "Gallery page" });
    expect(briefText(added)).toContain("Purpose and features\n- To be confirmed\n- Gallery page (added by us, please confirm)");
  });

  test("a client line the user edited is marked as ours, with no quote", () => {
    const edited = draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Shop" });
    const text = briefText(edited);
    expect(text).toContain("Deliverables\n- Shop (added by us, please confirm)");
    expect(text).not.toContain('("website")');
  });

  test("a field with no lines is left out, but a None stated line stays", () => {
    const emptied = draftReducer(start, { type: "removeLine", list: "budget", id: "budget-1" });
    const text = briefText(emptied);
    expect(text).not.toContain("Budget");
    expect(text).toContain("Not included\n- None stated");
  });

  test("has no trailing blank lines", () => {
    expect(briefText(start)).toBe(briefText(start).trimEnd());
  });
});

describe("checklistText", () => {
  test("the user's own words are always marked", () => {
    const draft = draftReducer(start, { type: "addLine", list: "checklist", id: "new", text: "Logo" });
    expect(checklistText(draft)).toBe(
      "DELIVERABLES CHECKLIST\n\n[ ] Website (pages to be confirmed)\n[ ] Logo (added by us, please confirm)",
    );
  });

  test("the client's quote is not repeated in the checklist", () => {
    expect(checklistText(start)).toBe("DELIVERABLES CHECKLIST\n\n[ ] Website (pages to be confirmed)");
  });

  test("if the user emptied the checklist, it does not claim nothing is confirmed", () => {
    let draft = start;
    for (const line of start.checklist) draft = draftReducer(draft, { type: "removeLine", list: "checklist", id: line.id });
    expect(checklistText(draft)).toBe("DELIVERABLES CHECKLIST\n\nNo items.");
  });

  test("the checklist can be empty", () => {
    expect(checklistText({ ...start, checklist: [] })).toBe(
      "DELIVERABLES CHECKLIST\n\nNothing is confirmed yet, so there is nothing to list.",
    );
  });
});

describe("questionsText", () => {
  test("the questions are ready to send", () => {
    const text = questionsText({ ...start, questions: start.questions.slice(1, 3) });
    expect(text).toBe(
      `Hi! A few quick questions before I start:\n\n1. ${start.questions[1].text}\n2. ${start.questions[2].text}\n\nThank you!`,
    );
  });

  test("one question is sent without a number, and the opening says one", () => {
    const only = { ...start, questions: start.questions.slice(1, 2) };
    expect(questionsText(only)).toBe(
      "Hi! One quick question before I start:\n\nWhich pages do you need? A list of page names is enough.\n\nThank you!",
    );
    expect(questionsText(only, true)).toBe(
      "Thanks for your answers! One more question before I start:\n\nWhich pages do you need? A list of page names is enough.\n\nThank you!",
    );
  });

  test("questions are numbered in their current order, and edits are included", () => {
    let draft = draftReducer(start, { type: "moveQuestion", id: "q2", by: -1 });
    draft = draftReducer(draft, { type: "editQuestion", id: "q3", text: "When do you need it?" });
    const lines = questionsText(draft).split("\n");
    expect(lines[2]).toMatch(/^1\. Which pages do you need\?/);
    expect(lines[3]).toMatch(/^2\. What should the website do/);
    expect(lines[4]).toBe("3. When do you need it?");
    expect(lines.at(-1)).toBe("Thank you!");
  });

  test("questions still in 'More questions' are not copied", () => {
    expect(questionsText(start)).not.toContain("domain name");
    const used = draftReducer(start, { type: "useQuestion", id: "q8" });
    expect(questionsText(used)).toContain("8. Do you already have a domain name and hosting?");
  });

  test("no questions gives nothing to copy", () => {
    expect(questionsText({ ...start, questions: [] })).toBe("");
  });
});
