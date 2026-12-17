/**
 * Round 3 improvement 3: the questions in English, Hinglish or Tanglish, with one-line answer choices, as a chat
 * message or an email.
 *
 * The engine writes every question from a fixed set of English templates (src/engine/decisions.ts), sometimes with
 * `I suggested "…". ` or `You said "…". ` in front, and "Who will provide the …?" for content. So a question is
 * translated by finding its template, never by an AI, and the client's own words inside quotes are kept as they are.
 * A question the user edited matches no template: it is sent exactly as they typed it, without choices.
 *
 * The Hinglish and Tanglish lines are drafts until two native speakers approve them (docs/LANGUAGES.md).
 * tests/unit/screen/languages.test.ts checks that every engine template has a line here in every language.
 */
import type { DraftQuestion } from "@/lib/draft";

export type Language = "en" | "hinglish" | "tanglish";
export type SendFormat = "chat" | "email";

export const LANGUAGES: { id: Language; name: string }[] = [
  { id: "en", name: "English" },
  { id: "hinglish", name: "Hinglish" },
  { id: "tanglish", name: "Tanglish" },
];

type Lines = Record<Language, string>;
interface Template {
  /** The Hinglish and Tanglish question. English is the key. */
  hinglish: string;
  tanglish: string;
  /** One-line answer choices, the same choices in each language. */
  choices?: Record<Language, string[]>;
}

const choices = (en: string[], hinglish: string[], tanglish: string[]) => ({ en, hinglish, tanglish });

const WHO_KEEPS = choices(
  ["you", "your staff", "me, for a monthly fee"],
  ["aap khud", "aapka staff", "main, monthly fee par"],
  ["neenga", "unga staff", "naan, monthly fee-ku"],
);
const YES_NO = choices(["yes", "no"], ["haan", "nahi"], ["irukku", "illa"]);
const PAY_ONLINE = choices(
  ["pay online (UPI or card)", "pay when they get the order", "both"],
  ["online pay (UPI ya card)", "order milne par pay", "dono"],
  ["online pay (UPI illa card)", "order vandhappuram pay", "rendum"],
);
const DELIVERY = choices(["delivery", "pickup", "both"], ["delivery", "pickup", "dono"], ["delivery", "pickup", "rendum"]);

/** Keyed by the engine's exact English text. */
export const TEMPLATES: Record<string, Template> = {
  "What exactly should be delivered: a website, an app, a logo, or something else?": {
    hinglish: "Exactly kya deliver karna hai: website, app, logo, ya kuch aur?",
    tanglish: "Exact-a enna deliver pannanum: website, app, logo, illa vera edhavadhu?",
    choices: choices(
      ["a website", "an app", "a logo", "something else"],
      ["website", "app", "logo", "kuch aur"],
      ["website", "app", "logo", "vera edhavadhu"],
    ),
  },
  "What should the website do for you: show your work, bring in enquiries, sell online, or something else?": {
    hinglish: "Website aapke liye kya karegi: aapka kaam dikhayegi, enquiries layegi, online bechegi, ya kuch aur?",
    tanglish:
      "Website ungalukku enna pannanum: unga work-a kaattanum, enquiries kondu varanum, online-la vikkanum, illa vera edhavadhu?",
    choices: choices(
      ["show my work", "bring in enquiries", "sell online", "something else"],
      ["kaam dikhana", "enquiries lana", "online bechna", "kuch aur"],
      ["work-a kaattanum", "enquiries varanum", "online-la vikkanum", "vera edhavadhu"],
    ),
  },
  "What is it for, and who will use it?": {
    hinglish: "Yeh kis kaam ke liye hai, aur ise kaun use karega?",
    tanglish: "Idhu edhukku, yaar use pannuvaanga?",
  },
  "For online ordering, should customers pay online, pay when they get the order, or something else?": {
    hinglish: "Online order mein customers kaise pay karenge: online, order milne par, ya kuch aur?",
    tanglish: "Online order-la customers eppadi pay pannuvaanga: online-a, order vandhappuram-a, illa vera edhavadhu?",
    choices: PAY_ONLINE,
  },
  "For online ordering, will you deliver, offer pickup, or both?": {
    hinglish: "Online order mein aap delivery karenge, pickup rakhenge, ya dono?",
    tanglish: "Online order-ku neenga delivery pannuveengala, pickup-a, illa rendum-a?",
    choices: DELIVERY,
  },
  "For online ordering, should customers pay online, pay when they get the order, or something else? And will you deliver, offer pickup, or both?":
    {
      hinglish:
        "Online order mein customers kaise pay karenge: online, order milne par, ya kuch aur? Aur aap delivery karenge, pickup rakhenge, ya dono?",
      tanglish:
        "Online order-la customers eppadi pay pannuvaanga: online-a, order vandhappuram-a, illa vera edhavadhu? Neenga delivery pannuveengala, pickup-a, illa rendum-a?",
      choices: choices(
        ["pay online, with delivery", "pay online, pickup only", "pay on delivery", "something else"],
        ["online pay, delivery ke saath", "online pay, sirf pickup", "delivery par pay", "kuch aur"],
        ["online pay, delivery-oda", "online pay, pickup mattum", "delivery-la pay", "vera edhavadhu"],
      ),
    },
  "Who will keep the items and prices up to date after launch?": {
    hinglish: "Launch ke baad items aur prices kaun update karega?",
    tanglish: "Launch-ku appuram items, prices yaar update pannuvaanga?",
    choices: WHO_KEEPS,
  },
  "For bookings, should people pay online, pay in person, or something else?": {
    hinglish: "Booking ke liye log online pay karenge, aakar pay karenge, ya kuch aur?",
    tanglish: "Booking-ku online-la pay pannanuma, nerla vandhu pay pannanuma, illa vera edhavadhu?",
    choices: choices(
      ["pay online", "pay in person", "bookings are free"],
      ["online pay", "aakar pay", "booking free hai"],
      ["online pay", "nerla pay", "booking free"],
    ),
  },
  "Who will keep the booking times up to date?": {
    hinglish: "Booking ke time kaun update karega?",
    tanglish: "Booking timings yaar update pannuvaanga?",
    choices: WHO_KEEPS,
  },
  "Who should be able to sign up and log in: customers, staff, or someone else?": {
    hinglish: "Sign up aur login kaun kar paayega: customers, staff, ya koi aur?",
    tanglish: "Yaar sign up panni login pannalaam: customers, staff, illa vera yaaravadhu?",
    choices: choices(
      ["customers", "staff", "both", "no login needed"],
      ["customers", "staff", "dono", "login nahi chahiye"],
      ["customers", "staff", "rendum", "login venaam"],
    ),
  },
  "Who will write the blog posts?": {
    hinglish: "Blog posts kaun likhega?",
    tanglish: "Blog posts yaar ezhuthuvaanga?",
    choices: choices(["you", "your staff", "me, for a fee"], ["aap khud", "aapka staff", "main, fee par"], ["neenga", "unga staff", "naan, fee-ku"]),
  },
  "Which pages do you need? A list of page names is enough.": {
    hinglish: "Aapko kaun kaun se pages chahiye? Sirf page names ki list kaafi hai.",
    tanglish: "Ungalukku endha endha pages venum? Page names list mattum podhum.",
  },
  "How many do you need: screens, pages, designs or files?": {
    hinglish: "Aapko kitne chahiye: screens, pages, designs ya files?",
    tanglish: "Ungalukku evvalavu venum: screens, pages, designs illa files?",
  },
  "What date do you need it by, and is that date fixed?": {
    hinglish: "Aapko yeh kis date tak chahiye, aur kya woh date fixed hai?",
    tanglish: "Endha date-kulla venum, andha date fixed-a?",
    choices: choices(
      ["the date is fixed", "the date can move a little"],
      ["date fixed hai", "date thodi aage-peeche ho sakti hai"],
      ["date fixed", "date konjam maaralaam"],
    ),
  },
  "What needs to be true for you to call it finished?": {
    hinglish: "Kya hone par aap ise finished maanenge?",
    tanglish: "Enna aanaa idhu mudinjiduchunu solluveenga?",
  },
  "Do you have a look in mind? Links to two or three examples you like would help.": {
    hinglish: "Look ke liye aapke mann mein kuch hai? Aapko pasand aane wale do-teen examples ke links bhej dijiye.",
    tanglish: "Look pathi edhavadhu idea irukka? Ungalukku pidicha rendu moonu examples links anuppunga.",
  },
  "What budget range do you have in mind?": {
    hinglish: "Aapka budget range kya hai?",
    tanglish: "Unga budget range evvalavu?",
    choices: choices(
      ["under ₹10,000", "₹10,000 to ₹25,000", "₹25,000 to ₹50,000", "above ₹50,000"],
      ["₹10,000 se kam", "₹10,000 se ₹25,000", "₹25,000 se ₹50,000", "₹50,000 se zyada"],
      ["₹10,000-ku keezha", "₹10,000 to ₹25,000", "₹25,000 to ₹50,000", "₹50,000-ku mela"],
    ),
  },
  "Do you already have a domain name and hosting?": {
    hinglish: "Kya aapke paas pehle se domain name aur hosting hai?",
    tanglish: "Ungakitta already domain name, hosting irukka?",
    choices: choices(
      ["both", "only the domain", "neither"],
      ["dono hain", "sirf domain hai", "dono nahi hain"],
      ["rendum irukku", "domain mattum irukku", "rendum illa"],
    ),
  },
  "Do you already have a domain name?": {
    hinglish: "Kya aapke paas pehle se domain name hai?",
    tanglish: "Ungakitta already domain name irukka?",
    choices: YES_NO,
  },
  "Do you already have hosting?": {
    hinglish: "Kya aapke paas pehle se hosting hai?",
    tanglish: "Ungakitta already hosting irukka?",
    choices: YES_NO,
  },
  "Where will the logo be used?": {
    hinglish: "Logo kahan kahan use hoga?",
    tanglish: "Logo enga enga use aagum?",
    choices: choices(
      ["website", "social media", "print (boards, cards)", "everywhere"],
      ["website", "social media", "print (board, card)", "har jagah"],
      ["website", "social media", "print (board, card)", "ella edathulayum"],
    ),
  },
  "How many logo options or files do you need?": {
    hinglish: "Aapko kitne logo options ya files chahiye?",
    tanglish: "Evvalavu logo options illa files venum?",
    choices: choices(["1 option", "2 or 3 options", "more than 3"], ["1 option", "2 ya 3 options", "3 se zyada"], ["1 option", "2 illa 3 options", "3-ku mela"]),
  },
  "What exactly should be delivered?": {
    hinglish: "Exactly kya deliver karna hai?",
    tanglish: "Exact-a enna deliver pannanum?",
  },
  "Should that be part of this project: yes, no, or later?": {
    hinglish: "Kya yeh is project ka part hona chahiye: haan, nahi, ya baad mein?",
    tanglish: "Idhu indha project-la irukkanuma: aamaa, venaam, illa appuram?",
    choices: choices(["yes", "no", "later"], ["haan", "nahi", "baad mein"], ["aamaa", "venaam", "appuram"]),
  },
  "How many exactly do you need?": {
    hinglish: "Aapko exactly kitne chahiye?",
    tanglish: "Exact-a evvalavu venum?",
  },
  "What do you mean by that? Links to two or three examples you like would help.": {
    hinglish: "Isse aapka kya matlab hai? Aapko pasand aane wale do-teen examples ke links bhej dijiye.",
    tanglish: "Adhu-na enna artham? Ungalukku pidicha rendu moonu examples links anuppunga.",
  },
  "Can you tell me exactly what you need?": {
    hinglish: "Aapko exactly kya chahiye, thoda bata sakte hain?",
    tanglish: "Ungalukku exact-a enna venumnu konjam solla mudiyuma?",
  },
};

/** "Who will provide the photos and logo?" */
const WHO_PROVIDES = /^Who will provide the (.+)\?$/;
const ITEM_NAMES: Record<string, Lines> = {
  text: { en: "text", hinglish: "text", tanglish: "text" },
  photos: { en: "photos", hinglish: "photos", tanglish: "photos" },
  logo: { en: "logo", hinglish: "logo", tanglish: "logo" },
};
const PROVIDES: Record<Exclude<Language, "en">, (items: string) => string> = {
  hinglish: (items) => `${items} kaun dega?`,
  tanglish: (items) => `${items} yaar tharuvaanga?`,
};
const PROVIDES_CHOICES = choices(
  ["you", "me", "some from each"],
  ["aap denge", "main dunga", "thoda aap, thoda main"],
  ["neenga tharuveenga", "naan tharen", "konjam neenga, konjam naan"],
);

const AND: Lines = { en: " and ", hinglish: " aur ", tanglish: " and " };
/** The words around the client's own quotes. Each takes the quotes, already joined. */
const SUGGESTED: Lines = { en: "I suggested {}. ", hinglish: "Maine {} suggest kiya tha. ", tanglish: "Naan {} suggest pannen. " };
const YOU_SAID: Lines = { en: "You said {}. ", hinglish: "Aapne kaha tha {}. ", tanglish: "Neenga {} nu sonneenga. " };

/** `"a", "b" and "c"` in the language. Only the word between the last two quotes changes. */
const relist = (quotes: string, lang: Language) => quotes.replace(/" and "(?![\s\S]*" and ")/, `"${AND[lang]}"`);

export interface Translated {
  text: string;
  /** One-line answer choices. Empty when the question has none, or the user edited it. */
  choices: string[];
}

/**
 * The question in `lang`, with its choices. Null when it matches no template (the user edited it): then it is sent as
 * typed. Exported for tests.
 */
export function translateQuestion(text: string, lang: Language): Translated | null {
  // Peel the engine's own lead-ins off the front.
  const lead = /^(?:I suggested ("[\s\S]+?")\. )?(?:You said ("[\s\S]+?")\. )?(?=\S)/.exec(text);
  const suggested = lead?.[1];
  const said = lead?.[2];
  const ask = text.slice(lead?.[0].length ?? 0);

  let body: Translated | null = null;
  const template = TEMPLATES[ask];
  if (template) {
    body = { text: lang === "en" ? ask : template[lang], choices: template.choices?.[lang] ?? [] };
  } else {
    const items = WHO_PROVIDES.exec(ask)?.[1];
    const names = items?.split(/, | and /);
    if (names && names.every((name) => name in ITEM_NAMES)) {
      const listed = names.map((name) => ITEM_NAMES[name][lang]);
      const joined = listed.length < 2 ? listed.join("") : `${listed.slice(0, -1).join(", ")}${AND[lang]}${listed.at(-1)}`;
      const said = lang === "en" ? ask : PROVIDES[lang](joined);
      body = { text: said.charAt(0).toUpperCase() + said.slice(1), choices: PROVIDES_CHOICES[lang] };
    }
  }
  if (!body) return null;

  const fill = (frame: string, quotes: string) => frame.replace("{}", () => relist(quotes, lang));
  const front = (suggested ? fill(SUGGESTED[lang], suggested) : "") + (said ? fill(YOU_SAID[lang], said) : "");
  return { text: front + body.text, choices: body.choices };
}

const LETTERS = "abcdefgh";
const choiceLine = (list: string[]) => list.map((choice, i) => `${LETTERS[i]}) ${choice}`).join("   ");

interface Words {
  opening(one: boolean, followUp: boolean): string;
  hint(one: boolean): string;
  thanks: string;
  subject: string;
  greeting: string;
  signOff: string;
}

const WORDS: Record<Language, Words> = {
  en: {
    opening: (one, followUp) =>
      followUp
        ? `Thanks for your answers! ${one ? "One more question" : "A few more questions"} before I start:`
        : `${one ? "One quick question" : "A few quick questions"} before I start:`,
    hint: (one) => (one ? "You can just reply with the letter." : "You can just reply with the letters, like 1a, 2b."),
    thanks: "Thank you!",
    subject: "A few questions before I start",
    greeting: "Hi",
    signOff: "Thanks,",
  },
  hinglish: {
    opening: (one, followUp) =>
      followUp
        ? `Jawab ke liye thanks! Shuru karne se pehle ${one ? "ek aur sawaal" : "kuch aur sawaal"}:`
        : `Kaam shuru karne se pehle ${one ? "ek chhota sawaal" : "kuch chhote sawaal"}:`,
    hint: (one) => (one ? "Aap sirf letter bhi bhej sakte hain." : "Aap sirf letters bhi bhej sakte hain, jaise 1a, 2b."),
    thanks: "Thank you!",
    subject: "Kaam shuru karne se pehle kuch sawaal",
    greeting: "Namaste",
    signOff: "Dhanyavaad,",
  },
  tanglish: {
    opening: (one, followUp) =>
      followUp
        ? `Badhil-ku thanks! Start panradhukku munnadi ${one ? "innum oru kelvi" : "innum sila kelvigal"}:`
        : `Velai start panradhukku munnadi ${one ? "oru chinna kelvi" : "sila chinna kelvigal"}:`,
    hint: (one) => (one ? "Letter mattum anuppinaa podhum." : "Letters mattum anuppinaa podhum, udhaaranam 1a, 2b."),
    thanks: "Romba thanks!",
    subject: "Velai start panradhukku munnadi sila kelvigal",
    greeting: "Vanakkam",
    signOff: "Nandri,",
  },
};

export interface SendOptions {
  language: Language;
  format: SendFormat;
  /** Questions after the client's reply. */
  followUp?: boolean;
  /** Add the one-line answer choices. */
  withChoices?: boolean;
}

/**
 * The questions, ready to send in the chosen language and format. Empty when there are none. One question is sent
 * without a number. Choices go on the line under their question, lettered, so the client can answer "1a, 2b".
 */
export function questionsMessage(questions: DraftQuestion[], options: SendOptions): string {
  if (questions.length === 0) return "";
  const { language, format, followUp = false, withChoices = true } = options;
  const words = WORDS[language];
  const one = questions.length === 1;
  const items = questions.map((q) => translateQuestion(q.text, language) ?? { text: q.text, choices: [] });
  const anyChoices = withChoices && items.some((item) => item.choices.length > 0);

  const list = items
    .map((item, i) => {
      const line = one ? item.text : `${i + 1}. ${item.text}`;
      return withChoices && item.choices.length > 0 ? `${line}\n${one ? "" : "   "}${choiceLine(item.choices)}` : line;
    })
    .join(one ? "" : "\n");
  const body = [words.opening(one, followUp), list, ...(anyChoices ? [words.hint(one)] : [])];

  if (format === "email") {
    return [`Subject: ${words.subject}`, `${words.greeting},`, ...body, words.signOff].join("\n\n");
  }
  const opening = followUp ? body[0] : `${words.greeting}! ${body[0]}`;
  return [opening, ...body.slice(1), words.thanks].join("\n\n");
}
