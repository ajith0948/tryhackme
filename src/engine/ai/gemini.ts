/** The Gemini call. Server only. Never log the prompt or the reply: they hold the client's text. */
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Sentence } from "../text";
import { JSON_SCHEMA, SYSTEM_PROMPT, userPrompt } from "./prompt";

/** Tried in this order. Newer models have a much smaller free limit. */
export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const TOTAL_MS = 25_000;
const ONE_MODEL_MS = 12_000;

export async function proposeWithGemini(sentences: Sentence[]): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");

  const ai = new GoogleGenAI({ apiKey });
  const abortSignal = AbortSignal.timeout(TOTAL_MS); // shared by both models
  let failure: unknown;

  for (const model of MODELS) {
    try {
      const reply = await ai.models.generateContent({
        model,
        contents: userPrompt(sentences),
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: JSON_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 4096,
          abortSignal,
          httpOptions: { timeout: ONE_MODEL_MS },
        },
      });
      return JSON.parse(reply.text ?? "");
    } catch (error) {
      failure = error;
      if (abortSignal.aborted) break;
    }
  }
  throw failure;
}
