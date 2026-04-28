import { describe, expect, it } from "vitest";
import { transformListingsToCandidates } from "./etl.js";
import { simulatedListings } from "./simulatedData.js";

describe("deal quality ETL", () => {
  it("normalizes simulated listing feed into grouped candidates", () => {
    const candidates = transformListingsToCandidates(simulatedListings);
    expect(candidates.length).toBeGreaterThan(3);

    const nanticoke = candidates.find((candidate) => candidate.brand === "nanticoke");
    expect(nanticoke).toBeDefined();
    expect(nanticoke?.category).toBe("preroll");
    expect(nanticoke?.weight_grams).toBe(2.5);
    expect(nanticoke?.price_stats.store_count).toBe(2);
    expect(nanticoke?.price_stats.median_price).toBe(32.5);
  });
});

