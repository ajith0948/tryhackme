/** The Gemini call. Server only. Never log the prompt or the reply: they hold the client's text. */
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Sentence } from "../text";
import { JSON_SCHEMA, systemPrompt, userPrompt } from "./prompt";

/** Tried in this order. Newer models have a much smaller free limit. */
export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const TOTAL_MS = 25_000;
const ONE_MODEL_MS = 12_000;
/** Google is often busy for a moment. After both models fail, wait this long and try both again. */
const PAUSES_MS = [1_000, 2_000, 3_000];
const CHECK_MS = 3_000;

/** Busy, slow or a broken reply can pass. A bad key or a used-up limit will not pass in a few seconds. */
const mayPass = (error: unknown): boolean => !(error instanceof ApiError) || error.status >= 500;

/** Is the key accepted? Asks only for the model's name, so it uses none of the free limit. */
export async function checkGemini(): Promise<"ok" | "down" | "off"> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return "off";
  try {
    await new GoogleGenAI({ apiKey }).models.get({ model: MODELS[0], config: { httpOptions: { timeout: CHECK_MS } } });
    return "ok";
  } catch {
    return "down";
  }
}

export async function proposeWithGemini(sentences: Sentence[]): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");

  const ai = new GoogleGenAI({ apiKey });
  const abortSignal = AbortSignal.timeout(TOTAL_MS); // shared by every try
  let failure: unknown;

  rounds: for (let round = 0; ; round++) {
    let again = false;
    for (const model of MODELS) {
      try {
        const reply = await ai.models.generateContent({
          model,
          contents: userPrompt(sentences),
          config: {
            systemInstruction: systemPrompt(sentences),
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
        if (mayPass(error)) again = true;
        if (abortSignal.aborted) break rounds;
      }
    }
    if (!again || round >= PAUSES_MS.length) break;
    await new Promise((done) => setTimeout(done, PAUSES_MS[round]));
    if (abortSignal.aborted) break;
  }
  // Only the kind of failure, never its text: the text could hold the client's words.
  console.error("AI unavailable:", failure instanceof ApiError ? failure.status : "no usable answer");
  throw failure;
}
