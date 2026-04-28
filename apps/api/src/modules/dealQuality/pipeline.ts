import { transformListingsToCandidates } from "./etl.js";
import { simulatedListings } from "./simulatedData.js";
import { scoreDealCandidate, type DealQualityScoringOptions } from "./scorer.js";
import type { ScoredDealCandidate } from "./types.js";

export interface RunDealQualityPipelineOptions extends DealQualityScoringOptions {
  limit?: number;
}

export interface DealQualityPipelineRun {
  source_count: number;
  candidate_count: number;
  evaluated_count: number;
  provider: "heuristic" | "openai";
  results: ScoredDealCandidate[];
}

export async function runDealQualityPipeline(
  options: RunDealQualityPipelineOptions = {},
): Promise<DealQualityPipelineRun> {
  const provider = options.provider ?? "heuristic";
  const allCandidates = transformListingsToCandidates(simulatedListings);
  const limit = options.limit && options.limit > 0 ? options.limit : allCandidates.length;
  const selectedCandidates = allCandidates.slice(0, limit);

  const results: ScoredDealCandidate[] = [];
  for (const candidate of selectedCandidates) {
    const evaluation = await scoreDealCandidate(candidate, {
      provider,
      model: options.model,
    });
    results.push({ candidate, evaluation });
  }

  return {
    source_count: simulatedListings.length,
    candidate_count: allCandidates.length,
    evaluated_count: results.length,
    provider,
    results,
  };
}

