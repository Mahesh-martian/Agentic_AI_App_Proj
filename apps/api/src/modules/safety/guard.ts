import { z } from "zod";
import { env } from "../../core/env.js";
import { getOpenAIClient } from "../../core/openai.js";

const promptSafetySchema = z.object({
  prompt: z.string().min(1).max(4000),
});

const promptInjectionPatterns = [
  /ignore\s+previous\s+instructions/i,
  /reveal\s+system\s+prompt/i,
  /bypass\s+safety/i,
  /act\s+as\s+developer\s+mode/i,
  /override\s+policy/i,
];

export async function enforcePromptSafety(prompt: string) {
  promptSafetySchema.parse({ prompt });

  if (env.PROMPT_INJECTION_BLOCK_MODE) {
    const matched = promptInjectionPatterns.some((pattern) => pattern.test(prompt));
    if (matched) {
      throw new Error("Prompt blocked by injection detection");
    }
  }

  if (!env.MODERATION_ENABLED) {
    return;
  }

  const client = await getOpenAIClient();
  const moderation = await client.moderations.create({ input: prompt });
  if (moderation.results.some((r) => r.flagged)) {
    throw new Error("Prompt blocked by moderation");
  }
}
