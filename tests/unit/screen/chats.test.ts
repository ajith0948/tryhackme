import { describe, expect, test } from "vitest";
import { MAX_CHARS, type ReviewResult } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import {
  FIRST_CHAT_ID,
  answeredLater,
  chatInput,
  chatStatusLine,
  chatTitle,
  chatsReducer,
  conversationText,
  emptyChat,
  fromLatestReply,
  initialChats,
  replyFits,
  replySummary,
  requestText,
  turnStarts,
  verdict,
  type Chat,
  type ChatsAction,
  type ChatsState,
} from "@/lib/chats";
import { questionsText } from "@/lib/copy-text";
import { answeredText } from "@/lib/verdict-words";
import { createDraft } from "@/lib/draft";

const run = (state: ChatsState, ...actions: ChatsAction[]) => actions.reduce(chatsReducer, state);
const chat = (state: ChatsState, id = state.activeId) => state.chats.find((c) => c.id === id)!;
const ok = (result: ReviewResult) => ({ ok: true as const, result });
/** The row of one decision in a reply summary. */
function rowOf(summary: ReturnType<typeof replySummary>, decision: string) {
  const row = summary.answered.find((r) => r.decision === decision);
  if (!row) throw new Error(`No row for ${decision}`);
  return row;
}
const failed = { ok: false as const, message: "Something went wrong. Your text is still here." };

/** A chat with the bakery message reviewed. */
function reviewed(): ChatsState {
  return run(
    initialChats(),
    { type: "setText", id: FIRST_CHAT_ID, text: "  Need a website for my bakery.  " },
    { type: "send", id: FIRST_CHAT_ID, token: "t1", kind: "first" },
    { type: "answer", id: FIRST_CHAT_ID, token: "t1", outcome: ok(EXPECTED_BAKERY) },
  );
}

describe("the list of chats", () => {
  test("starts with one empty chat, open", () => {
    const state = initialChats();
    expect(state.chats).toHaveLength(1);
    expect(state.activeId).toBe(FIRST_CHAT_ID);
    expect(chatTitle(chat(state))).toBe("New chat");
  });

  test("New chat adds a chat on top and opens it", () => {
    const state = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "A logo" }, { type: "new", id: "b" });
    expect(state.chats.map((c) => c.id)).toEqual(["b", FIRST_CHAT_ID]);
    expect(state.activeId).toBe("b");
  });

  test("New chat reuses an empty chat instead of making another", () => {
    const once = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "A logo" }, { type: "new", id: "b" });
    const twice = run(once, { type: "open", id: FIRST_CHAT_ID }, { type: "new", id: "c" });
    expect(twice.chats.map((c) => c.id)).toEqual(["b", FIRST_CHAT_ID]);
    expect(twice.activeId).toBe("b");
  });

  test("opening an unknown chat changes nothing", () => {
    const state = initialChats();
    expect(chatsReducer(state, { type: "open", id: "nope" })).toBe(state);
  });

  test("each chat keeps its own text", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "A bakery website" },
      { type: "new", id: "b" },
      { type: "setText", id: "b", text: "A tuition centre website" },
      { type: "open", id: FIRST_CHAT_ID },
    );
    expect(chat(state).text).toBe("A bakery website");
    expect(chat(state, "b").text).toBe("A tuition centre website");
  });

  test("deleting the open chat opens its neighbour", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "one" },
      { type: "new", id: "b" },
      { type: "setText", id: "b", text: "two" },
      { type: "new", id: "c" },
      { type: "setText", id: "c", text: "three" },
      { type: "open", id: "b" },
      { type: "remove", id: "b", fallbackId: "x" },
    );
    expect(state.chats.map((c) => c.id)).toEqual(["c", FIRST_CHAT_ID]);
    expect(state.activeId).toBe(FIRST_CHAT_ID);
  });

  test("deleting another chat keeps the open one open", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "one" },
      { type: "new", id: "b" },
      { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" },
    );
    expect(state.chats.map((c) => c.id)).toEqual(["b"]);
    expect(state.activeId).toBe("b");
  });

  test("deleting the last chat leaves one empty chat", () => {
    const state = run(initialChats(), { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" });
    expect(state.chats).toEqual([emptyChat("x")]);
    expect(state.activeId).toBe("x");
  });

  test("Undo puts a deleted chat back where it was, and opens it", () => {
    const before = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "one" }, { type: "new", id: "b" }, { type: "setText", id: "b", text: "two" });
    const gone = chat(before, FIRST_CHAT_ID);
    const after = run(before, { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" }, { type: "restore", chat: gone, index: 1 });
    expect(after.chats.map((c) => c.id)).toEqual(["b", FIRST_CHAT_ID]);
    expect(after.activeId).toBe(FIRST_CHAT_ID);
  });

  test("Undo of the only chat removes the empty chat that replaced it", () => {
    const before = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "one" });
    const gone = chat(before);
    const after = run(before, { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" }, { type: "restore", chat: gone, index: 0 });
    expect(after.chats.map((c) => c.id)).toEqual([FIRST_CHAT_ID]);
  });

  test("Undo of a chat that was not open keeps the open chat open", () => {
    const before = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "one" }, { type: "new", id: "b" }, { type: "setText", id: "b", text: "two" });
    const gone = chat(before, FIRST_CHAT_ID);
    const after = run(
      before,
      { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" },
      { type: "restore", chat: gone, index: 1, wasActive: false },
    );
    expect(after.chats.map((c) => c.id)).toEqual(["b", FIRST_CHAT_ID]);
    expect(after.activeId).toBe("b");
  });

  test("a chat deleted while it was being reviewed comes back ready to try again", () => {
    const before = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Need a website" },
      { type: "send", id: FIRST_CHAT_ID, token: "t1", kind: "first" },
    );
    const gone = chat(before);
    const after = run(
      before,
      { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t1", outcome: ok(EXPECTED_BAKERY) },
      { type: "restore", chat: gone, index: 0 },
    );
    expect(chat(after)).toMatchObject({ status: "editing", pending: null, text: "Need a website", turns: [] });
  });
});

describe("reviewing a chat", () => {
  test("the first review sends the trimmed text and keeps it as the first turn", () => {
    const state = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "  Need a website.  " });
    expect(requestText(chat(state), "first")).toBe("Need a website.");
    const working = run(state, { type: "send", id: FIRST_CHAT_ID, token: "t1", kind: "first" });
    expect(chat(working)).toMatchObject({ status: "working", turns: ["Need a website."] });
  });

  test("a finished review shows the result, a fresh draft and the Review tab", () => {
    const done = chat(reviewed());
    expect(done.status).toBe("done");
    expect(done.result).toBe(EXPECTED_BAKERY);
    expect(done.draft).toEqual(createDraft(EXPECTED_BAKERY));
    expect(done.tab).toBe("review");
    expect(done.round).toBe(1);
    expect(done.seenRound).toBe(0);
    expect(chat(run(reviewed(), { type: "seen", id: FIRST_CHAT_ID })).seenRound).toBe(1);
  });

  test("a failed first review keeps the text and shows the message", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Need a website." },
      { type: "send", id: FIRST_CHAT_ID, token: "t1", kind: "first" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t1", outcome: failed },
    );
    expect(chat(state)).toMatchObject({ status: "failed", error: failed.message, text: "Need a website.", turns: [] });
    // Typing again clears the failure.
    expect(chat(run(state, { type: "setText", id: FIRST_CHAT_ID, text: "Need a website!" }))).toMatchObject({ status: "editing", error: null });
  });

  test("an old answer is ignored", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Need a website." },
      { type: "send", id: FIRST_CHAT_ID, token: "old", kind: "first" },
      { type: "startAgain", id: FIRST_CHAT_ID },
      { type: "answer", id: FIRST_CHAT_ID, token: "old", outcome: ok(EXPECTED_BAKERY) },
    );
    expect(chat(state).status).toBe("editing");
  });

  test("an answer for a deleted chat changes nothing", () => {
    const state = run(reviewed(), { type: "new", id: "b" }, { type: "remove", id: FIRST_CHAT_ID, fallbackId: "x" });
    expect(chatsReducer(state, { type: "answer", id: FIRST_CHAT_ID, token: "t1", outcome: ok(EXPECTED_VAGUE) })).toBe(state);
  });

  test("reviews in two chats run side by side", () => {
    const state = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Bakery" },
      { type: "send", id: FIRST_CHAT_ID, token: "a", kind: "first" },
      { type: "new", id: "b" },
      { type: "setText", id: "b", text: "Vague" },
      { type: "send", id: "b", token: "b1", kind: "first" },
      { type: "answer", id: FIRST_CHAT_ID, token: "a", outcome: ok(EXPECTED_BAKERY) },
      { type: "answer", id: "b", token: "b1", outcome: ok(EXPECTED_VAGUE) },
    );
    expect(chat(state, FIRST_CHAT_ID).result).toBe(EXPECTED_BAKERY);
    expect(chat(state, "b").result).toBe(EXPECTED_VAGUE);
    expect(state.activeId).toBe("b");
  });

  test("draft edits go to the right chat", () => {
    const state = run(reviewed(), { type: "draft", id: FIRST_CHAT_ID, action: { type: "removeQuestion", id: "q1" } });
    expect(chat(state).draft!.edited).toBe(true);
    expect(chat(state).draft!.questions.map((q) => q.id)).not.toContain("q1");
  });

  test("edits are refused while a reply is checked, because the draft is about to be rebuilt", () => {
    const state = run(
      reviewed(),
      { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000 rupees." },
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" },
      { type: "draft", id: FIRST_CHAT_ID, action: { type: "removeQuestion", id: "q1" } },
    );
    expect(chat(state).draft!.edited).toBe(false);
  });

  test("Start again keeps a reply that was typed but not sent", () => {
    const state = run(reviewed(), { type: "setReply", id: FIRST_CHAT_ID, text: " By 20 October. " }, { type: "startAgain", id: FIRST_CHAT_ID });
    expect(chat(state).text).toBe("Need a website for my bakery.\n\nBy 20 October.");
  });

  test("the tab is kept per chat", () => {
    expect(chat(run(reviewed(), { type: "setTab", id: FIRST_CHAT_ID, tab: "questions" })).tab).toBe("questions");
  });

  test("Start again puts the whole conversation back in the paste box", () => {
    const state = run(
      reviewed(),
      { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000 rupees." },
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: ok(EXPECTED_VAGUE) },
      { type: "startAgain", id: FIRST_CHAT_ID },
    );
    expect(chat(state)).toMatchObject({
      status: "editing",
      text: "Need a website for my bakery.\n\nBudget is 30,000 rupees.",
      turns: [],
      result: null,
      draft: null,
    });
  });
});

describe("the client's reply", () => {
  test("the reply is sent together with the earlier messages, a blank line apart", () => {
    const state = run(reviewed(), { type: "setReply", id: FIRST_CHAT_ID, text: "  Budget is 30,000 rupees.  " });
    expect(requestText(chat(state), "reply")).toBe("Need a website for my bakery.\n\nBudget is 30,000 rupees.");
  });

  test("while the reply is checked, the last result stays", () => {
    const state = run(
      reviewed(),
      { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000 rupees." },
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" },
    );
    expect(chat(state)).toMatchObject({ status: "done", updating: true, result: EXPECTED_BAKERY });
    // The reply box is locked until the answer comes.
    expect(chat(run(state, { type: "setReply", id: FIRST_CHAT_ID, text: "changed" })).reply).toBe("Budget is 30,000 rupees.");
  });

  test("a checked reply becomes the next turn, and the box empties", () => {
    const state = run(
      reviewed(),
      { type: "draft", id: FIRST_CHAT_ID, action: { type: "removeQuestion", id: "q1" } },
      { type: "setTab", id: FIRST_CHAT_ID, tab: "questions" },
      { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000 rupees." },
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: ok(EXPECTED_VAGUE) },
    );
    const done = chat(state);
    expect(done.turns).toEqual(["Need a website for my bakery.", "Budget is 30,000 rupees."]);
    expect(done).toMatchObject({ reply: "", updating: false, result: EXPECTED_VAGUE, round: 2, tab: "review" });
    expect(done.draft).toEqual(createDraft(EXPECTED_VAGUE));
  });

  test("a failed reply keeps the reply and the last result", () => {
    const state = run(
      reviewed(),
      { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000 rupees." },
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: failed },
    );
    expect(chat(state)).toMatchObject({
      status: "done",
      updating: false,
      updateError: failed.message,
      reply: "Budget is 30,000 rupees.",
      result: EXPECTED_BAKERY,
      turns: ["Need a website for my bakery."],
      round: 1,
    });
    // Typing clears the message.
    expect(chat(run(state, { type: "setReply", id: FIRST_CHAT_ID, text: "Budget: 30,000" })).updateError).toBeNull();
  });

  test("typing a reply keeps the message of a failed Try again", () => {
    const state = run(
      reviewed(),
      { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "again" },
      { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: failed },
    );
    expect(chat(state)).toMatchObject({ updateKind: "again", updateError: failed.message });
    const typed = chat(run(state, { type: "setReply", id: FIRST_CHAT_ID, text: "We pay by UPI" }));
    expect(typed).toMatchObject({ reply: "We pay by UPI", updateError: failed.message });
  });

  test("an empty reply is never sent", () => {
    const state = run(reviewed(), { type: "setReply", id: FIRST_CHAT_ID, text: "   " }, { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" });
    expect(chat(state)).toMatchObject({ updating: false, pending: null, updateKind: null });
  });

  test("the chat remembers whether a reply or Try again is running, and which one failed", () => {
    const replying = run(reviewed(), { type: "setReply", id: FIRST_CHAT_ID, text: "Budget is 30,000." }, { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "reply" });
    expect(chat(replying).updateKind).toBe("reply");
    expect(chatStatusLine(chat(replying))).toBe("Checking the reply…");
    const retried = run(reviewed(), { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "again" });
    expect(chatStatusLine(chat(retried))).toBe("Reviewing…");
    const failedAgain = run(retried, { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: failed });
    expect(chat(failedAgain)).toMatchObject({ updateKind: "again", updateError: failed.message });
    const worked = run(retried, { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: ok(EXPECTED_BAKERY) });
    expect(chat(worked).updateKind).toBeNull();
  });

  test("an Unclear point counts as answered when a later message confirms the same decision and nothing asks about it", () => {
    const first = "Budget is flexible. Need it before Diwali.";
    const reply = "The budget is 30,000 rupees.";
    const original = conversationText([first, reply]);
    const at = (text: string) => ({ text, start: original.indexOf(text), end: original.indexOf(text) + text.length });
    const base = EXPECTED_BAKERY.points[0];
    const result: ReviewResult = {
      ...EXPECTED_BAKERY,
      original,
      points: [
        { ...base, id: "c1", label: "confirmed", decision: "budget", quote: at("30,000 rupees") },
        { ...base, id: "u1", label: "unclear", decision: "budget", quote: at("Budget is flexible") },
        { ...base, id: "u2", label: "unclear", decision: "deadline", quote: at("before Diwali") },
      ],
      questions: [{ id: "q1", text: "What date?", decisions: ["deadline"] }],
      moreQuestions: [],
    };
    const done: Chat = { ...emptyChat("a"), status: "done", turns: [first, reply], result, draft: createDraft(result) };
    expect([...answeredLater(done)]).toEqual(["u1"]);
    // Still asked about: not answered.
    const asked = { ...result, moreQuestions: [{ id: "q2", text: "Budget range?", decisions: ["budget" as const] }] };
    expect(answeredLater({ ...done, result: asked }).size).toBe(0);
    // Before any reply, nothing is answered.
    expect(answeredLater({ ...done, turns: [original] }).size).toBe(0);
  });

  test("the reply summary groups what the reply settled by topic, and lists what is left to ask", () => {
    const first = "Need a website for my bakery.";
    const reply = "Payment by UPI, pickup only. Home, Menu and Contact pages.";
    const original = conversationText([first, reply]);
    const at = (text: string) => ({ text, start: original.indexOf(text), end: original.indexOf(text) + text.length });
    const base = EXPECTED_BAKERY.points[0];
    const result: ReviewResult = {
      ...EXPECTED_BAKERY,
      original,
      projectType: "website",
      points: [
        { ...base, id: "a", label: "confirmed", decision: "deliverable", title: "Website", quote: at("website") },
        { ...base, id: "b", label: "confirmed", decision: "ordering-payment", title: "UPI", quote: at("UPI") },
        { ...base, id: "c", label: "confirmed", decision: "ordering-delivery", title: "Pickup", quote: at("pickup only") },
        { ...base, id: "d", label: "confirmed", decision: "size", title: "Home, Menu and Contact", quote: at("Home, Menu and Contact") },
      ],
      questions: [{ id: "q1", text: "Who will keep the items and prices up to date after launch?", decisions: ["ordering-upkeep"] }],
      moreQuestions: [],
    };
    const done = { ...emptyChat("a"), status: "done" as const, turns: [first, reply], result, draft: createDraft(result) };
    expect(replySummary(done)).toEqual({
      answered: [
        { decision: "ordering-payment", topic: "Payment", items: [{ text: "UPI", quote: "UPI" }], excluded: [] },
        { decision: "ordering-delivery", topic: "Delivery or pickup", items: [{ text: "Pickup", quote: "pickup only" }], excluded: [] },
        {
          decision: "size",
          topic: "Pages",
          items: [{ text: "Home, Menu and Contact", quote: "Home, Menu and Contact" }],
          excluded: [],
        },
      ],
      toAsk: [{ id: "q1", text: "Who will keep the items and prices up to date after launch?" }],
    });
    // Before any reply nothing is "answered in the reply".
    expect(replySummary({ ...done, turns: [original] }).answered).toEqual([]);
    // With the list emptied, the questions left are the ones under More questions.
    const emptied = { ...done, draft: { ...done.draft, questions: [], moreQuestions: [{ id: "q9", text: "Domain?" }] } };
    expect(replySummary(emptied).toAsk).toEqual([{ id: "q9", text: "Domain?" }]);
  });

  describe("a reply that says no to something", () => {
    const first = "Need a website for my bakery.";
    const reply = "No delivery, customers pick up from the shop. We will write the text and send the photos.";
    const original = conversationText([first, reply]);
    const at = (text: string) => ({ text, start: original.indexOf(text), end: original.indexOf(text) + text.length });
    const base = EXPECTED_BAKERY.points[0];
    const summaryFor = (points: ReviewResult["points"], questions: ReviewResult["questions"] = []) => {
      const result: ReviewResult = { ...EXPECTED_BAKERY, original, projectType: "website", points, questions, moreQuestions: [] };
      const done = { ...emptyChat("a"), status: "done" as const, turns: [first, reply], result, draft: createDraft(result) };
      return replySummary(done);
    };
    const noDelivery = {
      ...base,
      id: "x",
      label: "confirmed" as const,
      decision: "ordering-delivery" as const,
      title: "Delivery",
      exclusion: true,
      quote: at("No delivery"),
    };
    const pickup = {
      ...base,
      id: "y",
      label: "confirmed" as const,
      decision: "ordering-delivery" as const,
      title: "Pickup from the shop",
      exclusion: false,
      quote: at("pick up from the shop"),
    };

    test("wanted and unwanted items are kept apart, whichever the client said first", () => {
      for (const points of [[noDelivery, pickup], [pickup, noDelivery]]) {
        const row = rowOf(summaryFor(points), "ordering-delivery");
        expect(row.items.map((item) => item.text)).toEqual(["Pickup from the shop"]);
        expect(row.excluded.map((item) => item.text)).toEqual(["Delivery"]);
        expect(answeredText(row.topic, row.items, row.excluded)).toBe("Pickup from the shop, no delivery");
      }
    });

    test("an unwanted item alone reads as unwanted", () => {
      const row = rowOf(summaryFor([noDelivery]), "ordering-delivery");
      expect(answeredText(row.topic, row.items, row.excluded)).toBe("no delivery");
    });

    test("hosting still to ask: the row says Domain, not Domain and hosting", () => {
      const domain = {
        ...base,
        id: "d",
        label: "confirmed" as const,
        decision: "hosting" as const,
        title: "Sweetcrumbs.in",
        exclusion: false,
        quote: at("send the photos"),
      };
      const asked = [{ id: "q1", text: "Do you already have hosting?", decisions: ["hosting" as const] }];
      expect(rowOf(summaryFor([domain], asked), "hosting").topic).toBe("Domain");
      expect(rowOf(summaryFor([domain]), "hosting").topic).toBe("Domain and hosting");
      // The reply settled hosting itself, and the engine still asks for the domain.
      const hosting = { ...domain, title: "Hosting on Vercel" };
      const askedDomain = [{ id: "q1", text: "Do you already have a domain name?", decisions: ["hosting" as const] }];
      expect(rowOf(summaryFor([hosting], askedDomain), "hosting").topic).toBe("Hosting");
      // A bare "godaddy.com" may be either, so the engine asks about both: the row does not say it is settled.
      const company = { ...domain, title: "godaddy.com" };
      const askedBoth = [{ id: "q1", text: "Do you already have a domain name and hosting?", decisions: ["hosting" as const] }];
      expect(rowOf(summaryFor([company], askedBoth), "hosting").topic).toBe("Domain or hosting");
    });

    test("the update and booking topics are short", () => {
      const upkeep = { ...pickup, decision: "ordering-upkeep" as const, title: "Client's son keeps items and prices up to date" };
      const booking = { ...pickup, id: "z", decision: "booking-timetable" as const, title: "Client updates the times" };
      expect(summaryFor([upkeep, booking]).answered.map((row) => row.topic)).toEqual(["Updates", "Booking times"]);
    });
  });

  test("Try again reviews the same conversation again", () => {
    const state = run(reviewed(), { type: "send", id: FIRST_CHAT_ID, token: "t2", kind: "again" });
    expect(requestText(chat(reviewed()), "again")).toBe("Need a website for my bakery.");
    const done = run(state, { type: "answer", id: FIRST_CHAT_ID, token: "t2", outcome: ok(EXPECTED_VAGUE) });
    expect(chat(done)).toMatchObject({ turns: ["Need a website for my bakery."], result: EXPECTED_VAGUE, round: 2 });
  });

  test("a reply that makes the conversation too long does not fit", () => {
    const state = reviewed();
    const room = MAX_CHARS - chat(state).turns[0].length - 2;
    expect(replyFits({ ...chat(state), reply: "x".repeat(room) })).toBe(true);
    expect(replyFits({ ...chat(state), reply: "x".repeat(room + 1) })).toBe(false);
  });

  test("turns start where the joined text says", () => {
    const turns = ["Need a website.", "Budget 30,000.", "By 20 October."];
    const text = conversationText(turns);
    turnStarts(turns).forEach((start, i) => expect(text.slice(start, start + turns[i].length)).toBe(turns[i]));
    expect(turnStarts(turns)[0]).toBe(0);
  });

  test("the points from the newest reply are picked out by where their quote is", () => {
    const first = "Need a website.";
    const reply = "The budget is 30,000 rupees.";
    const original = conversationText([first, reply]);
    const start = original.indexOf("30,000 rupees");
    const result: ReviewResult = {
      ...EXPECTED_VAGUE,
      original,
      points: [
        { ...EXPECTED_VAGUE.points[0], id: "p1", label: "confirmed", quote: { text: "website", start: 7, end: 14 } },
        { ...EXPECTED_VAGUE.points[0], id: "p2", label: "confirmed", title: "30,000 rupees", quote: { text: "30,000 rupees", start, end: start + 13 } },
      ],
    };
    const state: Chat = { ...emptyChat("a"), status: "done", turns: [first, reply], result, draft: createDraft(result) };
    expect(fromLatestReply(state).confirmed.map((p) => p.id)).toEqual(["p2"]);
    expect(fromLatestReply({ ...state, turns: [first] })).toEqual({ confirmed: [], unclear: [] });
  });
});

describe("is it ready to start?", () => {
  const draftWith = (result: ReviewResult) => createDraft(result);

  test("no questions left means good to go", () => {
    const result = { ...EXPECTED_BAKERY, questions: [], moreQuestions: [] };
    expect(verdict(result, draftWith(result))).toEqual({ kind: "ready", toAsk: 0, optional: 0 });
  });

  test("one or two questions left means nearly there", () => {
    const result = { ...EXPECTED_BAKERY, questions: EXPECTED_BAKERY.questions.slice(0, 2), moreQuestions: [] };
    expect(verdict(result, draftWith(result)).kind).toBe("almost");
  });

  test("more questions than that means not ready", () => {
    expect(verdict(EXPECTED_BAKERY, draftWith(EXPECTED_BAKERY)).kind).toBe("open");
  });

  test("the user's own removals count: questions they removed are answered", () => {
    const result = { ...EXPECTED_BAKERY, questions: EXPECTED_BAKERY.questions.slice(0, 1), moreQuestions: [] };
    const draft = { ...draftWith(result), questions: [] };
    expect(verdict(result, draft).kind).toBe("ready");
  });

  test("an emptied list with questions still under More questions is not ready", () => {
    const result = { ...EXPECTED_BAKERY, questions: [], moreQuestions: EXPECTED_BAKERY.questions.slice(0, 3) };
    expect(verdict(result, draftWith(result))).toEqual({ kind: "open", toAsk: 3, optional: 3 });
  });

  test("the quick check never says good to go", () => {
    const result: ReviewResult = { ...EXPECTED_BAKERY, mode: "quick", questions: [], moreQuestions: [] };
    expect(verdict(result, draftWith(result)).kind).toBe("quick");
  });
});

describe("what the sidebar shows", () => {
  test("the title is the start of the first message, without a greeting", () => {
    const named = (text: string) => chatTitle({ ...emptyChat("a"), text });
    expect(named("Hi! Need a website for my bakery Sweet Crumbs. About 5 pages")).toBe("Need a website for my bakery Sweet…");
    expect(named("Hello, we run a small tuition centre")).toBe("We run a small tuition centre");
    expect(named("Build a modern website quickly")).toBe("Build a modern website quickly");
    expect(named("Hi")).toBe("Hi");
    expect(named("   ")).toBe("New chat");
    expect(named("Superlongwordwithoutanyspacesatallthatkeepsgoingonandon").length).toBeLessThanOrEqual(41);
  });

  test("a greeting is only removed when it is a whole word", () => {
    const named = (text: string) => chatTitle({ ...emptyChat("a"), text });
    expect(named("Hiring a designer for my shop")).toBe("Hiring a designer for my shop");
    expect(named("Highly urgent: need a logo")).toBe("Highly urgent: need a logo");
    expect(named("Haircut salon needs a website")).toBe("Haircut salon needs a website");
    expect(named("Dear sir I need a website for my bakery")).toBe("Dear sir I need a website for my bakery");
    expect(named("Dear team we need a logo for our gym")).toBe("Dear team we need a logo for our gym");
    expect(named("Dear Ajith, we need a logo")).toBe("We need a logo");
    expect(named("Hey there, need a menu card")).toBe("Need a menu card");
  });

  test("Dear counts as a greeting only when a name or title stands before the comma or full stop", () => {
    const named = (text: string) => chatTitle({ ...emptyChat("a"), text });
    expect(named("Dear sir I need a website. It must have 5 pages.")).toBe("Dear sir I need a website. It must have…");
    expect(named("Dear sir, I need a website for my shop")).toBe("I need a website for my shop");
    expect(named("Dear Rahul Sharma, need a logo")).toBe("Need a logo");
  });

  test("sir, madam and team after Hi or Good morning are part of the greeting", () => {
    const named = (text: string) => chatTitle({ ...emptyChat("a"), text });
    expect(named("Good morning sir, need a website for my gym")).toBe("Need a website for my gym");
    expect(named("Hii team\nNeed an online store for sarees")).toBe("Need an online store for sarees");
    expect(named("Hello madam need a logo")).toBe("Need a logo");
    expect(named("Hello Sir/Madam, need a website for my shop")).toBe("Need a website for my shop");
    expect(named("Dear Sir/Madam, need a website")).toBe("Need a website");
    // Only a whole word: "teams" is the request.
    expect(named("Hi teams app wanted")).toBe("Teams app wanted");
    expect(named("Hi Madam's shop needs a site")).toBe("Madam's shop needs a site");
  });

  test("the status line says where the chat is", () => {
    expect(chatStatusLine(emptyChat("a"))).toBe("Empty");
    expect(chatStatusLine({ ...emptyChat("a"), text: "Need a site" })).toBe("Not reviewed yet");
    expect(chatStatusLine({ ...emptyChat("a"), status: "working" })).toBe("Reviewing…");
    expect(chatStatusLine({ ...emptyChat("a"), status: "failed" })).toBe("Review failed");
    expect(chatStatusLine(chat(reviewed()))).toBe("7 questions to ask");
    const ready = { ...EXPECTED_BAKERY, questions: [], moreQuestions: [] };
    expect(chatStatusLine({ ...chat(reviewed()), result: ready, draft: createDraft(ready) })).toBe("Good to go");
  });
});

describe("questions after a reply", () => {
  test("follow-up questions thank the client first", () => {
    const draft = createDraft(EXPECTED_BAKERY);
    expect(questionsText(draft, true).startsWith("Thanks for your answers! A few more questions before I start:\n\n1. ")).toBe(true);
    expect(questionsText(draft).startsWith("Hi! A few quick questions before I start:")).toBe(true);
  });
});

describe("logging in and out", () => {
  const saved = (id: string, text: string): Chat => ({ ...emptyChat(id), text });

  test("load puts the account's chats after the open ones and keeps the open chat open", () => {
    const open = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "Need a logo" }, { type: "new", id: "b" });
    const state = run(open, { type: "load", chats: [saved("x", "one"), saved("y", "two")] });
    expect(state.chats.map((c) => c.id)).toEqual(["b", FIRST_CHAT_ID, "x", "y"]);
    expect(state.activeId).toBe("b");
  });

  test("an empty open chat stays open and on top", () => {
    const state = run(initialChats(), { type: "load", chats: [saved("x", "one")] });
    expect(state.chats.map((c) => c.id)).toEqual([FIRST_CHAT_ID, "x"]);
    expect(state.activeId).toBe(FIRST_CHAT_ID);
  });

  test("a saved chat with the same id as an open one is not added: the open one stays", () => {
    const open = run(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text: "what I typed just now" });
    const state = run(open, { type: "load", chats: [saved(FIRST_CHAT_ID, "old"), saved("x", "one")] });
    expect(state.chats.map((c) => c.id)).toEqual([FIRST_CHAT_ID, "x"]);
    expect(chat(state, FIRST_CHAT_ID).text).toBe("what I typed just now");
  });

  test("the same id is never shown twice, even when the account sends it twice", () => {
    const state = run(initialChats(), { type: "load", chats: [saved("x", "first"), saved("x", "second")] });
    expect(state.chats.filter((c) => c.id === "x")).toHaveLength(1);
    expect(chat(state, "x").text).toBe("first");
  });

  test("loading nothing new changes nothing", () => {
    const state = initialChats();
    expect(chatsReducer(state, { type: "load", chats: [] })).toBe(state);
    expect(chatsReducer(state, { type: "load", chats: [emptyChat(FIRST_CHAT_ID)] })).toBe(state);
  });

  test("a loaded chat works like any other (open, change, delete, undo)", () => {
    const done = { ...chat(reviewed()), id: "x" };
    const state = run(initialChats(), { type: "load", chats: [done] }, { type: "open", id: "x" }, { type: "setTab", id: "x", tab: "brief" });
    expect(chat(state, "x").tab).toBe("brief");
    expect(run(state, { type: "remove", id: "x", fallbackId: "z" }).chats.map((c) => c.id)).toEqual([FIRST_CHAT_ID]);
  });

  test("reset leaves one fresh empty chat, open, and drops every other", () => {
    const busy = run(reviewed(), { type: "new", id: "b" }, { type: "setText", id: "b", text: "more" });
    const state = run(busy, { type: "reset", id: "fresh" });
    expect(state.chats).toEqual([emptyChat("fresh")]);
    expect(state.activeId).toBe("fresh");
  });

  test("a review answer that arrives after a reset is ignored", () => {
    const sent = run(
      initialChats(),
      { type: "setText", id: FIRST_CHAT_ID, text: "Need a logo" },
      { type: "send", id: FIRST_CHAT_ID, token: "t1", kind: "first" },
      { type: "reset", id: "fresh" },
    );
    const state = chatsReducer(sent, { type: "answer", id: FIRST_CHAT_ID, token: "t1", outcome: ok(EXPECTED_BAKERY) });
    expect(state).toBe(sent);
  });
});

describe("Round 3: chatInput", () => {
  const base = { ...emptyChat("a"), text: "  Asha: hi\nDev: hello\nAsha: poster  " };

  test("a first review sends the picked client, or the first name, and where the chat ends", () => {
    expect(chatInput(base, "first", ["Asha", "Dev"])).toEqual({ client: "Asha", chatEnd: base.text.trim().length });
    expect(chatInput({ ...base, client: "Dev" }, "first", ["Asha", "Dev"])?.client).toBe("Dev");
    expect(chatInput({ ...base, client: "Gone" }, "first", ["Asha", "Dev"])?.client).toBe("Asha");
  });

  test("not a chat: nothing extra is sent", () => {
    expect(chatInput(base, "first", [])).toBeUndefined();
  });

  test("a reply goes with the client the first review used, and the first turn is the chat", () => {
    const result = { chat: { client: "Dev", speakers: ["Asha", "Dev"] } } as unknown as ReviewResult;
    const done: Chat = { ...base, status: "done", turns: ["Asha: hi\nDev: hello\nAsha: poster", "A3 please"], result };
    expect(chatInput(done, "reply", [])).toEqual({ client: "Dev", chatEnd: done.turns[0].length });
  });
});

test("a pasted WhatsApp chat's title skips the date, time and name", () => {
  const chat = { ...emptyChat("a"), text: "16/12/26, 7:02 pm - Meena: Hi, I need a website for my bakery\n16/12/26, 7:03 pm - Ravi: ok" };
  expect(chatTitle(chat)).toBe("I need a website for my bakery…");
});
