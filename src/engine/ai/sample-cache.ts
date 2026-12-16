/**
 * A day's memory of the AI's answer for the three sample messages, in Redis. Server only.
 *
 * Only those three texts are ever looked up or stored. Any other text is a client's: it goes straight to the AI and
 * nothing about it is kept. What is stored is the AI's raw reply, so every point is still checked on every review.
 */
import { createHash } from "node:crypto";
import { withRedis } from "@/accounts/redis";
import { SAMPLES } from "@/contract/samples";
import { AiReplySchema } from "../ai-point";
import type { ProposePoints } from "../review";
import { maskContacts } from "../text";
import { MODELS } from "./gemini";
import { JSON_SCHEMA, SYSTEM_PROMPT, userPrompt } from "./prompt";

const ONE_DAY_SECONDS = 24 * 60 * 60;

const isSample = (maskedText: string): boolean =>
  SAMPLES.some((sample) => maskContacts(sample.text).trim() === maskedText.trim());

/** A reply that is worth keeping and worth using: it has the right shape and at least one point. */
function usable(reply: unknown): boolean {
  const parsed = AiReplySchema.safeParse(reply);
  return parsed.success && parsed.data.points.length > 0;
}

export function withSampleCache(propose: ProposePoints): ProposePoints {
  return async (maskedText, sentences) => {
    if (process.env.AI_PROVIDER === "ollama" || !isSample(maskedText)) return propose(maskedText, sentences);

    // A changed prompt, model or sample gives a new key, so an old answer is never used.
    const hash = createHash("sha256")
      .update(JSON.stringify([MODELS, SYSTEM_PROMPT, JSON_SCHEMA, userPrompt(sentences)]))
      .digest("hex");
    const key = `ai-sample:${hash}`;

    const stored = await withRedis((redis) => redis.get<string>(key));
    if (typeof stored === "string") {
      try {
        const reply: unknown = JSON.parse(stored);
        if (usable(reply)) return reply;
      } catch {
        // A broken value counts as a miss.
      }
    }

    const reply = await propose(maskedText, sentences);
    if (usable(reply)) await withRedis((redis) => redis.set(key, JSON.stringify(reply), { ex: ONE_DAY_SECONDS }));
    return reply;
  };
}
