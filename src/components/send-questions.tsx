"use client";

import { Languages } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyFallback, CopyLabel, useCopy } from "@/components/copy-bar";
import { Button } from "@/components/ui/button";
import type { DraftQuestion } from "@/lib/draft";
import { LANGUAGES, questionsMessage, type Language, type SendFormat } from "@/lib/languages";
import { cn } from "@/lib/utils";

const FORMATS: { id: SendFormat; name: string }[] = [
  { id: "chat", name: "Chat message" },
  { id: "email", name: "Email" },
];
const STORE_KEY = "briefready-send";

interface Choice {
  language: Language;
  format: SendFormat;
  withChoices: boolean;
}
const DEFAULT: Choice = { language: "en", format: "chat", withChoices: true };

/** The last choice, kept in this browser so the user does not pick it every time. */
function useSendChoice(): [Choice, (change: Partial<Choice>) => void] {
  const [choice, setChoice] = useState<Choice>(DEFAULT);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Partial<Choice> | null;
      if (!stored) return;
      const language = LANGUAGES.some((l) => l.id === stored.language) ? stored.language! : DEFAULT.language;
      const format = FORMATS.some((f) => f.id === stored.format) ? stored.format! : DEFAULT.format;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser after the first render
      setChoice({ language, format, withChoices: stored.withChoices !== false });
    } catch {
      // A broken value is ignored.
    }
  }, []);
  function change(next: Partial<Choice>) {
    setChoice((old) => {
      const merged = { ...old, ...next };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(merged));
      } catch {
        // Private mode: the choice lasts for this page only.
      }
      return merged;
    });
  }
  return [choice, change];
}

interface PickerProps<T extends string> {
  legend: string;
  name: string;
  options: { id: T; name: string }[];
  value: T;
  onChange(value: T): void;
}

function Picker<T extends string>({ legend, name, options, value, onChange }: PickerProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-panel p-1">
        {options.map((option) => (
          <label
            key={option.id}
            className={cn(
              "flex min-h-11 cursor-pointer items-center rounded-md px-3.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:min-h-9",
              option.id === value ? "bg-card text-brand shadow-panel" : "text-muted-foreground hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={option.id === value}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface SendQuestionsProps {
  questions: DraftQuestion[];
  /** After the client's reply, the message thanks them for their answers. */
  followUp?: boolean;
}

/** Round 3 improvement 3: the questions as a message ready to send, in English, Hinglish or Tanglish. */
export function SendQuestions({ questions, followUp = false }: SendQuestionsProps) {
  const [choice, change] = useSendChoice();
  const { copied, blocked, copy, closeBlocked } = useCopy();
  const text = questionsMessage(questions, { ...choice, followUp });
  if (text === "") return null;
  const id = "copy-send-questions";
  const label = choice.format === "email" ? "Copy email" : "Copy message";

  return (
    <section aria-labelledby="send-title" className="space-y-4 rounded-xl bg-card p-4 shadow-panel sm:p-5">
      <h4 id="send-title" className="flex items-center gap-2 text-base font-medium tracking-[-0.02em] text-ink">
        <Languages aria-hidden="true" className="size-[18px] text-ink-soft" />
        Send them to your client
      </h4>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Picker legend="Language" name="send-language" options={LANGUAGES} value={choice.language} onChange={(language) => change({ language })} />
        <Picker legend="As" name="send-format" options={FORMATS} value={choice.format} onChange={(format) => change({ format })} />
      </div>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={choice.withChoices}
          onChange={(event) => change({ withChoices: event.target.checked })}
          className="size-4 accent-[var(--color-ink)]"
        />
        Add answer choices (a, b, c), so the client can reply in a few letters
      </label>
      <pre
        aria-label="Message preview"
        className="max-h-80 overflow-auto rounded-lg border border-hairline bg-paper p-3.5 font-sans text-sm leading-6 whitespace-pre-wrap break-words text-ink"
      >
        {text}
      </pre>
      {choice.language !== "en" && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {LANGUAGES.find((l) => l.id === choice.language)?.name} is written from fixed lines, not by an AI. Questions you
          edited stay as you typed them, and the client&apos;s own words stay as they wrote them.
        </p>
      )}
      <Button
        id={id}
        type="button"
        aria-label={label}
        onClick={() => copy(id, label, text)}
        className={cn(
          "h-11 gap-2 rounded-lg px-4 text-sm font-medium hover:bg-ink-soft",
          copied === id && "bg-confirmed text-white hover:bg-confirmed",
        )}
      >
        <CopyLabel done={copied === id}>{label}</CopyLabel>
      </Button>
      <CopyFallback blocked={blocked} onClose={closeBlocked} />
    </section>
  );
}
