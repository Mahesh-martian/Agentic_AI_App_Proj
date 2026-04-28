import type { DealCandidate } from "./types.js";

const SYSTEM_PROMPT = "Your name is Phi, an AI math expert developed by Microsoft.";

const QUALITY_INSTRUCTION = [
  "You are a cannabis deal-quality reviewer.",
  "Classify whether this deal card is safe to publish to consumers.",
  "Use conservative judgment: fail obvious junk, warn uncertain rows, pass clear valid listings.",
  "Return EXACTLY one JSON object and nothing else (no markdown, no backticks, no commentary).",
  'Do not add extra keys. Required schema: {"status":"pass|warn|fail","score":0.0,"confidence":0.0,"reason_codes":["snake_case"],"summary":"short sentence"}',
  "reason_codes must contain at least one non-empty snake_case code.",
  "summary must be one short sentence.",
].join(" ");

export function buildDealQualityPrompt(candidate: DealCandidate): { system: string; user: string } {
  return {
    system: SYSTEM_PROMPT,
    user: `${QUALITY_INSTRUCTION}\n\nCandidate JSON:\n${JSON.stringify(candidate, null, 2)}`,
  };
}

