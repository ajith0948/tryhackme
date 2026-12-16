/** Which AI proposes the points. AI_PROVIDER=ollama keeps everything on this computer. */
import type { ProposePoints } from "../review";
import { checkGemini, proposeWithGemini } from "./gemini";
import { proposeWithOllama } from "./ollama";

export const proposePoints: ProposePoints = (_maskedText, sentences) =>
  process.env.AI_PROVIDER === "ollama" ? proposeWithOllama(sentences) : proposeWithGemini(sentences);

/** For the health check. "off" means no Gemini key, or a local model. */
export const aiStatus = async (): Promise<"ok" | "down" | "off"> =>
  process.env.AI_PROVIDER === "ollama" ? "off" : checkGemini();
