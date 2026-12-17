/** The local mode: Qwen through Ollama, so no text leaves this computer. */
import type { Sentence } from "../text";
import { JSON_SCHEMA, systemPrompt, userPrompt } from "./prompt";

const URL = "http://127.0.0.1:11434/api/chat";
const MODEL = "qwen2.5:7b";
const TIME_LIMIT_MS = 35_000;

export async function proposeWithOllama(sentences: Sentence[]): Promise<unknown> {
  const response = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      format: JSON_SCHEMA,
      options: { temperature: 0, num_ctx: 8192 },
      messages: [
        { role: "system", content: systemPrompt(sentences) },
        { role: "user", content: userPrompt(sentences) },
      ],
    }),
    signal: AbortSignal.timeout(TIME_LIMIT_MS),
  });
  if (!response.ok) throw new Error(`Ollama answered ${response.status}.`);
  const body = (await response.json()) as { message?: { content?: string } };
  return JSON.parse(body.message?.content ?? "");
}
