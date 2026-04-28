import { z } from "zod";
import { env } from "../../core/env.js";
import { getOpenAIClient } from "../../core/openai.js";
import { withRetryAndCircuitBreaker } from "../../core/resilience.js";
import { buildDealQualityPrompt } from "./prompt.js";
import type { DealCandidate, DealQualityResult, DealStatus } from "./types.js";

const snakeCaseCode = /^[a-z]+(?:_[a-z0-9]+)*$/;

const dealQualityResultSchema = z.object({
  status: z.enum(["pass", "warn", "fail"]),
  score: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  reason_codes: z.array(z.string().min(1).regex(snakeCaseCode)).min(1),
  summary: z.string().min(1).max(200),
});

export interface DealQualityScoringOptions {
  provider?: "heuristic" | "openai";
  model?: string;
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function scoreWithHeuristics(candidate: DealCandidate): DealQualityResult {
  const failReasons = new Set<string>();
  const warnReasons = new Set<string>();

  if (candidate.samples.length === 0) {
    failReasons.add("missing_source_sample");
  }

  if (candidate.samples.some((sample) => sample.price <= 0)) {
    failReasons.add("invalid_price");
  }

  if (candidate.weight_grams <= 0) {
    failReasons.add("invalid_weight");
  }

  if (/\b[a-z0-9]{35,}\b/.test(candidate.strain)) {
    failReasons.add("corrupted_listing_text");
  }

  if (candidate.price_stats.store_count === 1) {
    warnReasons.add("single_store_observation");
  }

  if (/(buy|anniversary|wednesday|deal|off)\b/i.test(candidate.strain)) {
    warnReasons.add("promotional_copy_in_title");
  }

  if (candidate.category === "vape" && candidate.price_stats.median_price > 90) {
    warnReasons.add("unusual_price_point");
  }

  if (candidate.category === "preroll" && candidate.weight_grams <= 1 && candidate.price_stats.median_price > 30) {
    warnReasons.add("unusual_price_point");
  }

  if (candidate.brand === candidate.strain) {
    warnReasons.add("brand_and_strain_not_distinct");
  }

  let status: DealStatus = "pass";
  let reasonCodes = ["listing_looks_consistent"];

  if (failReasons.size > 0) {
    status = "fail";
    reasonCodes = [...failReasons];
  } else if (warnReasons.size > 0) {
    status = "warn";
    reasonCodes = [...warnReasons];
  }

  const baseScore = status === "pass" ? 0.9 : status === "warn" ? 0.6 : 0.2;
  const confidence = clamp(0.45 + candidate.price_stats.store_count * 0.12 - (status === "warn" ? 0.08 : 0));
  const score = clamp(baseScore - (reasonCodes.length - 1) * 0.08);
  const summary =
    status === "pass"
      ? "Listing appears consistent and safe to publish."
      : status === "warn"
        ? "Listing has uncertain quality signals and should be reviewed."
        : "Listing has critical quality issues and should not be published.";

  return {
    status,
    score: Number(score.toFixed(3)),
    confidence: Number(confidence.toFixed(3)),
    reason_codes: reasonCodes,
    summary,
  };
}

async function scoreWithOpenAI(candidate: DealCandidate, model = env.OPENAI_MODEL): Promise<DealQualityResult> {
  const prompt = buildDealQualityPrompt(candidate);
  const client = await getOpenAIClient();

  const completion = await withRetryAndCircuitBreaker(async () =>
    client.chat.completions.create({
      model,
      temperature: 0,
      max_tokens: 220,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    }),
  );

  const text = completion.choices[0]?.message?.content;
  if (!text) {
    throw new Error("Deal quality scoring returned empty content");
  }

  const parsed = JSON.parse(text);
  return dealQualityResultSchema.parse(parsed);
}

export async function scoreDealCandidate(
  candidate: DealCandidate,
  options: DealQualityScoringOptions = {},
): Promise<DealQualityResult> {
  const provider = options.provider ?? "heuristic";

  if (provider === "openai") {
    return scoreWithOpenAI(candidate, options.model);
  }

  return scoreWithHeuristics(candidate);
}

