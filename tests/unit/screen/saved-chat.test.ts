import { describe, expect, test } from "vitest";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { review } from "@/engine/review";
import { chatsReducer, emptyChat, initialChats, FIRST_CHAT_ID, type Chat, type ChatsAction, type ChatsState } from "@/lib/chats";
import { CHAT_ID, MAX_TEXT, fromSaved, savedChatSchema, toSaved } from "@/lib/saved-chat";
import type { ReviewResult } from "@/contract";

const run = (state: ChatsState, ...actions: ChatsAction[]) => actions.reduce(chatsReducer, state);

/** A chat that was reviewed (and maybe answered), the way the screen gets there. */
function reviewed(result: ReviewResult, ...replies: Array<[string, ReviewResult]>): Chat {
  let state = run(
    initialChats(),
    { type: "setText", id: FIRST_CHAT_ID, text: result.original },
    { type: "send", id: FIRST_CHAT_ID, token: "t0", kind: "first" },
    { type: "answer", id: FIRST_CHAT_ID, token: "t0", outcome: { ok: true, result } },
  );
  replies.forEach(([reply, next], i) => {
    state = run(
      state,
      { type: "setReply", id: FIRST_CHAT_ID, text: reply },
      { type: "send", id: FIRST_CHAT_ID, token: `r${i}`, kind: "reply" },
      { type: "answer", id: FIRST_CHAT_ID, token: `r${i}`, outcome: { ok: true, result: next } },
    );
  });
  return state.chats[0];
}

/** What a trip through the database does to a chat: JSON out, JSON in. */
const viaJson = (chat: Chat) => fromSaved(JSON.parse(JSON.stringify(toSaved(chat))));

const none = async () => null;
const quick = (text: string) => review(text, none);

describe("toSaved and fromSaved", () => {
  test("a reviewed chat comes back the same, as done, with no new-result dot", () => {
    const chat = reviewed(EXPECTED_BAKERY);
    const back = viaJson(chat)!;
    expect(back).not.toBeNull();
    expect(back.status).toBe("done");
    expect(back.result).toEqual(chat.result);
    expect(back.draft).toEqual(chat.draft);
    expect(back.turns).toEqual(chat.turns);
    expect(back.text).toBe(chat.text);
    expect(back.round).toBe(back.seenRound);
  });

  test("real engine results (full and quick) all pass the shape", async () => {
    const texts = [
      "Need a modern website for my bakery. Online ordering with UPI. Launch ASAP, budget around 20k.",
      "I want an app like Uber but cheaper. Don't need a login. Hosting is not required.",
      "hi",
      "We need a logo, 3 variations, by 15 March. No stock photos please. Payment 50% advance.",
    ];
    for (const text of texts) {
      const result = await quick(text);
      const chat = reviewed(result);
      const back = viaJson(chat);
      expect(back, text).not.toBeNull();
      expect(back!.result).toEqual(result);
    }
    const full = await review("Need a website. Mail me at ravi@shop.in", async () => ({
      points: [{ sentence: 1, quote: "website", title: "Website", category: "deliverables", decision: "deliverable", label: "confirmed", exclusion: false }],
    }));
    expect(viaJson(reviewed(full))).not.toBeNull();
    expect(EXPECTED_VAGUE.mode).toBeDefined();
  });

  test("a conversation with a reply comes back with all its turns", () => {
    const second: ReviewResult = { ...EXPECTED_BAKERY, original: `${EXPECTED_BAKERY.original}\n\nUPI only.`, points: EXPECTED_BAKERY.points };
    const chat = reviewed(EXPECTED_BAKERY, ["UPI only.", second]);
    expect(chat.turns).toHaveLength(2);
    expect(viaJson(chat)!.turns).toEqual(chat.turns);
  });

  test("edits to the draft are kept", () => {
    const base = reviewed(EXPECTED_BAKERY);
    const state = run(
      { chats: [base], activeId: base.id },
      { type: "draft", id: base.id, action: { type: "addLine", list: "checklist", id: "mine", text: "Send the logo" } },
      { type: "setTab", id: base.id, tab: "brief" },
    );
    const back = viaJson(state.chats[0])!;
    expect(back.draft!.edited).toBe(true);
    expect(back.draft!.checklist.at(-1)).toMatchObject({ id: "mine", source: "user" });
    expect(back.tab).toBe("brief");
  });

  test("an unreviewed chat comes back as editing, with its text and reply", () => {
    const chat = { ...emptyChat("abc"), text: "Need a logo", reply: "half a reply" };
    const back = viaJson(chat)!;
    expect(back).toMatchObject({ id: "abc", status: "editing", text: "Need a logo", reply: "half a reply", result: null, draft: null, turns: [] });
  });

  test("leaves out what must not be saved: pending request, errors, updating", () => {
    const chat: Chat = {
      ...reviewed(EXPECTED_BAKERY),
      updating: true,
      updateError: "boom",
      updateKind: "reply",
      pending: { token: "secret-token", kind: "reply" },
      error: "old error",
    };
    const json = JSON.stringify(toSaved(chat));
    expect(json).not.toContain("secret-token");
    expect(json).not.toContain("boom");
    expect(json).not.toContain("old error");
    expect(Object.keys(toSaved(chat)).sort()).toEqual(["draft", "id", "reply", "result", "tab", "text", "turns"]);
    const back = fromSaved(JSON.parse(json))!;
    expect(back).toMatchObject({ status: "done", updating: false, updateError: null, updateKind: null, pending: null, error: null });
  });

  test("a chat whose review was still running is saved as editing, without turns", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Need a logo" },
      { type: "send", id: FIRST_CHAT_ID, token: "t", kind: "first" },
    );
    expect(state.chats[0].turns).toEqual(["Need a logo"]);
    expect(toSaved(state.chats[0]).turns).toEqual([]);
    expect(viaJson(state.chats[0])!.status).toBe("editing");
  });

  test("a very long paste is cut instead of making the chat unsavable", () => {
    const chat = { ...emptyChat("a"), text: "x".repeat(MAX_TEXT + 5000) };
    expect(toSaved(chat).text).toHaveLength(MAX_TEXT);
    expect(viaJson(chat)).not.toBeNull();
  });
});

/** A saved row that a test is free to break in any way. */
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("a broken or old row is never a Chat", () => {
  const good = () => JSON.parse(JSON.stringify(toSaved(reviewed(EXPECTED_BAKERY)))) as Row;

  test("the good row is fine (so the cases below fail for their own reason)", () => {
    expect(fromSaved(good())).not.toBeNull();
  });

  test.each([
    ["null", null],
    ["a string", "chat"],
    ["a number", 7],
    ["an array", []],
    ["an empty object", {}],
  ])("%s", (_name, value) => {
    expect(fromSaved(value)).toBeNull();
  });

  const damage: Array<[string, (row: Row) => void]> = [
    ["no id", (r) => delete r.id],
    ["an id with a slash", (r) => (r.id = "a/b")],
    ["an id that is too long", (r) => (r.id = "a".repeat(65))],
    ["an empty id", (r) => (r.id = "")],
    ["text is a number", (r) => (r.text = 5)],
    ["turns is not a list", (r) => (r.turns = "x")],
    ["turns hold a number", (r) => (r.turns = [1])],
    ["too many turns", (r) => (r.turns = Array(101).fill("a"))],
    ["a bad tab", (r) => (r.tab = "settings")],
    ["reply missing", (r) => delete r.reply],
    ["a result without a draft", (r) => (r.draft = null)],
    ["a draft without a result", (r) => (r.result = null)],
    ["result is a string", (r) => (r.result = "done")],
    ["result.points missing", (r) => delete r.result.points],
    ["result.points is not a list", (r) => (r.result.points = {})],
    ["a point with a bad label", (r) => (r.result.points[0].label = "maybe")],
    ["a point with a bad decision", (r) => (r.result.points[0].decision = "pizza")],
    ["a quote that moved", (r) => (r.result.points[0].quote.start += 1)],
    ["a quote past the end", (r) => (r.result.points[0].quote.end = 99999)],
    ["a quote with text that is not the original's", (r) => (r.result.points[0].quote.text = "nope")],
    ["original is not what the turns say", (r) => (r.result.original += " extra")],
    ["no turns for a result", (r) => (r.turns = [])],
    ["a brief with a bad field id", (r) => (r.result.brief[0].id = "colour")],
    ["a brief line with a bad source", (r) => (r.draft.brief[0].lines[0] = { id: "x", text: "t", source: "ai", quote: null })],
    ["draft.brief is null", (r) => (r.draft.brief = null)],
    ["draft.questions missing", (r) => delete r.draft.questions],
    ["draft.edited is a string", (r) => (r.draft.edited = "yes")],
    ["a huge checklist", (r) => (r.draft.checklist = Array(201).fill({ id: "a", text: "t", source: "client", quote: null }))],
    ["a huge line", (r) => (r.draft.checklist = [{ id: "a", text: "x".repeat(5000), source: "user", quote: null }])],
    ["too many questions", (r) => (r.result.questions = Array(8).fill(r.result.questions[0] ?? { id: "q", text: "t", decisions: [] }))],
    ["a question with a bad decision", (r) => (r.result.questions[0].decisions = ["pizza"])],
    ["summary missing", (r) => delete r.result.summary],
    ["mode is something else", (r) => (r.result.mode = "robot")],
  ];

  test.each(damage)("%s", (_name, hurt) => {
    const row = good();
    hurt(row);
    expect(fromSaved(row)).toBeNull();
  });

  test("extra unknown fields are dropped, not kept", () => {
    const row = { ...good(), evil: "x", pending: { token: "t" } };
    const parsed = savedChatSchema.parse(row);
    expect(Object.keys(parsed)).not.toContain("evil");
    expect(Object.keys(parsed)).not.toContain("pending");
  });
});

describe("CHAT_ID", () => {
  test.each(["a", "chat-1", "7f9c3a2e-1b44-4c0e-9d2e-5a1b2c3d4e5f", "A_b-9", "x".repeat(64)])("%s is fine", (id) => {
    expect(CHAT_ID.test(id)).toBe(true);
  });
  test.each(["", "x".repeat(65), "a b", "a/b", "a.b", "a:b", "é", "a\n", "../x", "a%20b"])("%j is not", (id) => {
    expect(CHAT_ID.test(id)).toBe(false);
  });
});

describe("Round 3: pasted chats", () => {
  test("the picked client is kept, and an old saved chat without one still loads", () => {
    const chat = { ...emptyChat("abc"), text: "Asha: hi\nDev: hello\nAsha: poster", client: "Asha" };
    expect(fromSaved(JSON.parse(JSON.stringify(toSaved(chat))))?.client).toBe("Asha");
    const old = toSaved({ ...chat, client: null });
    expect("client" in old).toBe(false);
    expect(fromSaved(JSON.parse(JSON.stringify(old)))?.client).toBeNull();
  });
});
