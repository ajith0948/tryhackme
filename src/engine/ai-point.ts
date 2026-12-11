/** What the AI may propose (RULES.md section 16). Checked with Zod before anything else reads it. */
import { z } from "zod";
import { DECISION_IDS, type Category, type DecisionId } from "@/contract";

export interface AiPoint {
  sentence: number;
  quote: string;
  title: string;
  category: Category;
  decision: DecisionId;
  label: "confirmed" | "unclear";
  exclusion: boolean;
}

const CATEGORIES = ["deliverables", "features", "constraints", "dates", "responsibilities", "look"] as const satisfies readonly Category[];

export const AiPointSchema = z.object({
  sentence: z.number().int(),
  quote: z.string(),
  title: z.string(),
  category: z.enum(CATEGORIES),
  decision: z.enum(DECISION_IDS),
  label: z.enum(["confirmed", "unclear"]),
  exclusion: z.boolean(),
});

export const AiReplySchema = z.object({ points: z.array(AiPointSchema) });

// The schema and the interface must describe the same thing.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const schemaMatchesInterface: Same<z.infer<typeof AiPointSchema>, AiPoint> = true;
void schemaMatchesInterface;
