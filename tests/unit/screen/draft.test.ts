import { describe, expect, test } from "vitest";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { createDraft, draftReducer, type Draft } from "@/lib/draft";

const start = createDraft(EXPECTED_VAGUE);
const field = (draft: Draft, id: string) => draft.brief.find((f) => f.id === id)!;
const ids = (draft: Draft) => draft.questions.map((q) => q.id);

describe("createDraft", () => {
  test("copies the result and starts unedited", () => {
    expect(start.edited).toBe(false);
    expect(start.brief.map((f) => f.id)).toEqual(EXPECTED_VAGUE.brief.map((f) => f.id));
    expect(field(start, "deliverables").lines[0]).toEqual({ id: "deliverables-1", text: "Website", source: "client", quote: "website" });
    expect(start.checklist).toEqual([{ id: "c1", text: "Website (pages to be confirmed)", source: "client", quote: "website" }]);
    expect(ids(start)).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7"]);
    expect(start.moreQuestions.map((q) => q.id)).toEqual(["q8"]);
  });

  test("does not share objects with the result", () => {
    const draft = createDraft(EXPECTED_BAKERY);
    draft.brief[0].lines[0].text = "changed";
    expect(EXPECTED_BAKERY.brief[0].lines[0].text).toBe("Website for a bakery");
  });
});

describe("draftReducer: lines", () => {
  test("an edited line no longer looks like the client's", () => {
    const draft = draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Shop" });
    expect(field(draft, "deliverables").lines[0]).toEqual({ id: "deliverables-1", text: "Shop", source: "user", quote: null });
    expect(draft.edited).toBe(true);
    expect(field(start, "deliverables").lines[0].source).toBe("client");
  });

  test("an edited checklist line is marked as the user's too", () => {
    const draft = draftReducer(start, { type: "editLine", list: "checklist", id: "c1", text: "Shop" });
    expect(draft.checklist[0]).toEqual({ id: "c1", text: "Shop", source: "user", quote: null });
  });

  test("saving the same text changes nothing", () => {
    expect(draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Website" })).toEqual(start);
    expect(draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "  Website  " })).toEqual(start);
  });

  test("lines can be added and removed", () => {
    const added = draftReducer(start, { type: "addLine", list: "checklist", id: "new", text: "Logo" });
    expect(added.checklist.at(-1)).toEqual({ id: "new", text: "Logo", source: "user", quote: null });
    expect(added.edited).toBe(true);
    expect(draftReducer(added, { type: "removeLine", list: "checklist", id: "new" }).checklist).toEqual(start.checklist);
    expect(draftReducer(added, { type: "editLine", list: "checklist", id: "new", text: " " }).checklist).toEqual(start.checklist);
  });

  test("a line can be added to a brief field", () => {
    const draft = draftReducer(start, { type: "addLine", list: "purpose", id: "x1", text: " Gallery page " });
    expect(field(draft, "purpose").lines.map((l) => l.text)).toEqual(["To be confirmed", "Gallery page"]);
    expect(field(draft, "purpose").lines[1].source).toBe("user");
  });

  test("a line break typed into a line becomes a space, so copied text stays one line per item", () => {
    const added = draftReducer(start, { type: "addLine", list: "checklist", id: "n", text: "Logo\n  and colours " });
    expect(added.checklist.at(-1)?.text).toBe("Logo and colours");
    const edited = draftReducer(start, { type: "editQuestion", id: "q1", text: "First\r\nsecond" });
    expect(edited.questions[0].text).toBe("First second");
  });

  test("an empty new line is not added", () => {
    expect(draftReducer(start, { type: "addLine", list: "checklist", id: "new", text: "   " })).toEqual(start);
  });

  test("a new line cannot reuse an id that is already there", () => {
    expect(draftReducer(start, { type: "addLine", list: "checklist", id: "c1", text: "Logo" })).toEqual(start);
  });

  test("unknown lists and ids change nothing", () => {
    expect(draftReducer(start, { type: "editLine", list: "deliverables", id: "nope", text: "x" })).toEqual(start);
    expect(draftReducer(start, { type: "removeLine", list: "deliverables", id: "nope" })).toEqual(start);
    expect(draftReducer(start, { type: "addLine", list: "other", id: "n", text: "x" })).toEqual(start);
  });

  test("a line is looked up only in the list it was named for", () => {
    expect(draftReducer(start, { type: "removeLine", list: "purpose", id: "deliverables-1" })).toEqual(start);
  });
});

describe("draftReducer: questions", () => {
  test("questions can be moved, removed and added", () => {
    expect(ids(draftReducer(start, { type: "moveQuestion", id: "q2", by: -1 })).slice(0, 2)).toEqual(["q2", "q1"]);
    expect(ids(draftReducer(start, { type: "moveQuestion", id: "q1", by: -1 }))).toEqual(ids(start));
    expect(ids(draftReducer(start, { type: "removeQuestion", id: "q1" }))).not.toContain("q1");
    const used = draftReducer(start, { type: "useQuestion", id: "q8" });
    expect(ids(used).at(-1)).toBe("q8");
    expect(used.moreQuestions).toEqual([]);
  });

  test("moving down works, and the last question cannot go further down", () => {
    expect(ids(draftReducer(start, { type: "moveQuestion", id: "q1", by: 1 })).slice(0, 2)).toEqual(["q2", "q1"]);
    expect(draftReducer(start, { type: "moveQuestion", id: "q7", by: 1 })).toEqual(start);
  });

  test("every real change sets edited, including moving", () => {
    expect(draftReducer(start, { type: "moveQuestion", id: "q2", by: -1 }).edited).toBe(true);
    expect(draftReducer(start, { type: "removeQuestion", id: "q1" }).edited).toBe(true);
    expect(draftReducer(start, { type: "useQuestion", id: "q8" }).edited).toBe(true);
    expect(draftReducer(start, { type: "editQuestion", id: "q1", text: "Why?" }).edited).toBe(true);
  });

  test("a question can be edited, and saving an empty one removes it", () => {
    const edited = draftReducer(start, { type: "editQuestion", id: "q1", text: "  Why?  " });
    expect(edited.questions[0]).toEqual({ id: "q1", text: "Why?" });
    expect(ids(draftReducer(start, { type: "editQuestion", id: "q1", text: "  " }))).not.toContain("q1");
  });

  test("saving the same question text changes nothing", () => {
    expect(draftReducer(start, { type: "editQuestion", id: "q2", text: start.questions[1].text })).toEqual(start);
  });

  test("unknown question ids change nothing", () => {
    expect(draftReducer(start, { type: "editQuestion", id: "nope", text: "x" })).toEqual(start);
    expect(draftReducer(start, { type: "removeQuestion", id: "nope" })).toEqual(start);
    expect(draftReducer(start, { type: "moveQuestion", id: "nope", by: 1 })).toEqual(start);
    expect(draftReducer(start, { type: "useQuestion", id: "q1" })).toEqual(start);
  });
});

test("the reducer never changes the draft it was given", () => {
  const before = structuredClone(start);
  draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Shop" });
  draftReducer(start, { type: "addLine", list: "checklist", id: "n", text: "Logo" });
  draftReducer(start, { type: "removeLine", list: "checklist", id: "c1" });
  draftReducer(start, { type: "moveQuestion", id: "q2", by: -1 });
  draftReducer(start, { type: "removeQuestion", id: "q1" });
  draftReducer(start, { type: "useQuestion", id: "q8" });
  expect(start).toEqual(before);
});
