export type DealStatus = "pass" | "warn" | "fail";

export interface RawMenuListing {
  platform: string;
  source_listing_url: string;
  store_name: string;
  city: string;
  state: string;
  price: number;
  scraped_at: string;
  product_title: string;
  brand_hint?: string;
  category_hint?: string;
}

export interface CandidateSample {
  platform: string;
  store_name: string;
  city: string;
  state: string;
  price: number;
  source_listing_url: string;
  last_seen: string;
}

export interface CandidatePriceStats {
  min_price: number;
  median_price: number;
  max_price: number;
  store_count: number;
  platforms: string[];
  operator_names: string[];
  operator_brand_aliases: string[];
  latest_seen: string;
}

export interface DealCandidate {
  gpid: string;
  brand: string;
  strain: string;
  form: string;
  category: string;
  weight_grams: number;
  price_stats: CandidatePriceStats;
  samples: CandidateSample[];
}

export interface DealQualityResult {
  status: DealStatus;
  score: number;
  confidence: number;
  reason_codes: string[];
  summary: string;
}

export interface ScoredDealCandidate {
  candidate: DealCandidate;
  evaluation: DealQualityResult;
}

