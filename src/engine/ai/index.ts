/** Which AI proposes the points. AI_PROVIDER=ollama keeps everything on this computer. */
import type { ProposePoints } from "../review";
import { proposeWithGemini } from "./gemini";
import { proposeWithOllama } from "./ollama";

export const proposePoints: ProposePoints = (_maskedText, sentences) =>
  process.env.AI_PROVIDER === "ollama" ? proposeWithOllama(sentences) : proposeWithGemini(sentences);
