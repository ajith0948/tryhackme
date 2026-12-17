/** Round 3 improvement 3: questions in English, Hinglish or Tanglish, with answer choices, as a chat or an email. */
import { describe, expect, test } from "vitest";
import { MAX_QUESTIONS } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";
import { ASK_LOGO_SIZE, ASK_LOGO_USE, ASK_MISSING, ASK_ORDERING, ASK_UNCLEAR, HOSTING_ITEMS } from "@/engine/decisions";
import { LANGUAGES, TEMPLATES, questionsMessage, translateQuestion, type Language } from "@/lib/languages";

const engineTemplates = [
  ...Object.values(ASK_MISSING).flatMap((byType) => Object.values(byType)),
  ...Object.values(ASK_UNCLEAR).flatMap((byType) => Object.values(byType ?? {})),
  ASK_ORDERING,
  ASK_LOGO_USE,
  ASK_LOGO_SIZE,
  ...HOSTING_ITEMS.map((item) => item.question),
];
const langs: Language[] = LANGUAGES.map((l) => l.id);

test("every question the engine can write has a line in every language", () => {
  for (const text of new Set(engineTemplates)) {
    expect(TEMPLATES[text], text).toBeDefined();
    for (const lang of langs) expect(translateQuestion(text, lang)?.text, `${lang}: ${text}`).toBeTruthy();
  }
});

test("choices are the same in number in every language", () => {
  for (const [text, t] of Object.entries(TEMPLATES)) {
    if (!t.choices) continue;
    expect(t.choices.hinglish.length, text).toBe(t.choices.en.length);
    expect(t.choices.tanglish.length, text).toBe(t.choices.en.length);
  }
});

test("the sample results' questions all translate", () => {
  for (const result of [EXPECTED_BAKERY, EXPECTED_VAGUE]) {
    for (const q of [...result.questions, ...result.moreQuestions].slice(0, MAX_QUESTIONS * 2)) {
      for (const lang of langs) expect(translateQuestion(q.text, lang), `${lang}: ${q.text}`).not.toBeNull();
    }
  }
});

describe("translateQuestion", () => {
  test("keeps the client's own words and translates the words around them", () => {
    const text = 'You said "about 5 pages" and "maybe a blog". Which pages do you need? A list of page names is enough.';
    expect(translateQuestion(text, "hinglish")?.text).toBe(
      'Aapne kaha tha "about 5 pages" aur "maybe a blog". Aapko kaun kaun se pages chahiye? Sirf page names ki list kaafi hai.',
    );
    expect(translateQuestion(text, "en")?.text).toBe(text);
  });

  test("a freelancer's suggestion lead-in is translated too", () => {
    const text = 'I suggested "20,000 rupees". What budget range do you have in mind?';
    const t = translateQuestion(text, "tanglish")!;
    expect(t.text).toBe('Naan "20,000 rupees" suggest pannen. Unga budget range evvalavu?');
    expect(t.choices).toHaveLength(4);
  });

  test("who provides the content, with the items listed", () => {
    expect(translateQuestion("Who will provide the text, photos and logo?", "hinglish")?.text).toBe("Text, photos aur logo kaun dega?");
  });

  test("an edited question matches nothing and is sent as typed", () => {
    expect(translateQuestion("Can we talk on Friday?", "hinglish")).toBeNull();
    const message = questionsMessage([{ id: "q1", text: "Can we talk on Friday?" }], { language: "hinglish", format: "chat" });
    expect(message).toContain("Can we talk on Friday?");
  });
});

describe("questionsMessage", () => {
  const questions = [
    { id: "q1", text: "What budget range do you have in mind?" },
    { id: "q2", text: "Which pages do you need? A list of page names is enough." },
  ];

  test("a chat message: numbered, choices lettered on one line, and a hint", () => {
    expect(questionsMessage(questions, { language: "en", format: "chat" })).toBe(
      [
        "Hi! A few quick questions before I start:",
        "1. What budget range do you have in mind?\n   a) under ₹10,000   b) ₹10,000 to ₹25,000   c) ₹25,000 to ₹50,000   d) above ₹50,000\n2. Which pages do you need? A list of page names is enough.",
        "You can just reply with the letters, like 1a, 2b.",
        "Thank you!",
      ].join("\n\n"),
    );
  });

  test("an email has a subject, a greeting and a sign-off", () => {
    const email = questionsMessage(questions, { language: "tanglish", format: "email" });
    expect(email.startsWith("Subject: ")).toBe(true);
    expect(email).toContain("Vanakkam,");
    expect(email.trimEnd().endsWith("Nandri,")).toBe(true);
  });

  test("choices can be left out, and nothing to ask gives nothing", () => {
    expect(questionsMessage(questions, { language: "en", format: "chat", withChoices: false })).not.toContain("a)");
    expect(questionsMessage([], { language: "en", format: "chat" })).toBe("");
  });
});
