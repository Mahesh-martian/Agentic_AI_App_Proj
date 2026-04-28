import { createHash } from "node:crypto";
import type { DealCandidate, RawMenuListing } from "./types.js";

interface NormalizedListing {
  gpid: string;
  brand: string;
  strain: string;
  category: string;
  form: string;
  weight_grams: number;
  sample: DealCandidate["samples"][number];
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

function detectCategory(raw: RawMenuListing): { form: string; category: string } {
  const haystack = `${raw.category_hint ?? ""} ${raw.product_title}`.toLowerCase();
  if (/pre[\s-]?roll|preroll/.test(haystack)) {
    return { form: "preroll", category: "preroll" };
  }
  if (/vape|disposable|cart/.test(haystack)) {
    return { form: "vape", category: "vape" };
  }
  return { form: "flower", category: "flower" };
}

function parseWeightGrams(rawTitle: string): number {
  const title = rawTitle.toLowerCase();

  const packCountFirst = title.match(/(\d+(?:\.\d+)?)\s*(?:pk|pack)\s*x\s*(\d+(?:\.\d+)?)\s*g/);
  if (packCountFirst) {
    const packCount = Number(packCountFirst[1]);
    const perUnit = Number(packCountFirst[2]);
    if (packCount > 0 && perUnit > 0) {
      return Number((packCount * perUnit).toFixed(3));
    }
  }

  const gramsFirst = title.match(/(\d+(?:\.\d+)?)\s*g\s*x\s*(\d+(?:\.\d+)?)/);
  if (gramsFirst) {
    const perUnit = Number(gramsFirst[1]);
    const packCount = Number(gramsFirst[2]);
    if (packCount > 0 && perUnit > 0) {
      return Number((packCount * perUnit).toFixed(3));
    }
  }

  const allWeights = [...title.matchAll(/(\d+(?:\.\d+)?)\s*g\b/g)].map((match) => Number(match[1]));
  if (allWeights.length > 0) {
    return Number(Math.max(...allWeights).toFixed(3));
  }

  return 1;
}

function parseBrand(raw: RawMenuListing): string {
  if (raw.brand_hint && raw.brand_hint.trim()) {
    return normalizeText(raw.brand_hint);
  }

  const title = normalizeText(raw.product_title);
  const words = title.split(" ").slice(0, 2).join(" ").trim();
  return words || "unknown_brand";
}

function parseStrain(raw: RawMenuListing, brand: string): string {
  const normalizedTitle = normalizeText(raw.product_title);
  if (!normalizedTitle) {
    return "unknown_strain";
  }

  const removeNoise = (value: string) =>
    value
      .replace(/\b(indica|sativa|hybrid)\b/g, " ")
      .replace(/\b(thc|cbd|terps)\s*\d+(?:\.\d+)?\b/g, " ")
      .replace(/\b(happy anniversary|weedy wednesday)\b/g, " ")
      .replace(/\bbuy\s+\d+\s+get\s+\d+\w*\s+\d+\s*off\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  if (normalizedTitle.startsWith(brand)) {
    const withoutBrand = removeNoise(normalizedTitle.slice(brand.length).trim());
    return withoutBrand || normalizedTitle;
  }

  return removeNoise(normalizedTitle) || normalizedTitle;
}

function generateGpid(brand: string, strain: string, category: string, weightGrams: number) {
  return createHash("sha256")
    .update(`${brand}|${strain}|${category}|${weightGrams}`)
    .digest("hex");
}

function normalizeListing(raw: RawMenuListing): NormalizedListing {
  const { category, form } = detectCategory(raw);
  const brand = parseBrand(raw);
  const strain = parseStrain(raw, brand);
  const weight_grams = parseWeightGrams(raw.product_title);
  const gpid = generateGpid(brand, strain, category, weight_grams);

  return {
    gpid,
    brand,
    strain,
    category,
    form,
    weight_grams,
    sample: {
      platform: raw.platform,
      store_name: raw.store_name,
      city: normalizeText(raw.city),
      state: raw.state,
      price: raw.price,
      source_listing_url: raw.source_listing_url,
      last_seen: raw.scraped_at,
    },
  };
}

export function transformListingsToCandidates(rawListings: RawMenuListing[]): DealCandidate[] {
  const grouped = new Map<string, NormalizedListing[]>();

  for (const raw of rawListings) {
    const normalized = normalizeListing(raw);
    const entries = grouped.get(normalized.gpid) ?? [];
    entries.push(normalized);
    grouped.set(normalized.gpid, entries);
  }

  const candidates: DealCandidate[] = [];
  for (const [gpid, entries] of grouped) {
    const first = entries[0];
    const samples = entries.map((entry) => entry.sample);
    const prices = samples.map((sample) => sample.price);
    const latestSeen = samples
      .map((sample) => new Date(sample.last_seen))
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const storeNames = [...new Set(samples.map((sample) => sample.store_name))];
    const platforms = [...new Set(samples.map((sample) => sample.platform))];

    candidates.push({
      gpid,
      brand: first.brand,
      strain: first.strain,
      form: first.form,
      category: first.category,
      weight_grams: first.weight_grams,
      price_stats: {
        min_price: Number(Math.min(...prices).toFixed(2)),
        median_price: Number(median(prices).toFixed(2)),
        max_price: Number(Math.max(...prices).toFixed(2)),
        store_count: storeNames.length,
        platforms,
        operator_names: storeNames,
        operator_brand_aliases: storeNames,
        latest_seen: latestSeen.toISOString(),
      },
      samples,
    });
  }

  return candidates.sort((left, right) => left.gpid.localeCompare(right.gpid));
}

