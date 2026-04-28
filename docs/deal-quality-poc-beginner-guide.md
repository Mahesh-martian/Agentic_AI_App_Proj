# Deal-Quality PoC Beginner Guide

This guide explains the PoC in simple terms:

1. **How data flows**
2. **How each file works (line-by-line reference)**
3. **How this maps to a production architecture**
4. **Where Prisma fits**

---

## 1) What this PoC does

The PoC simulates a cannabis listing quality pipeline:

1. Read simulated menu listings (Dutchie-style records).
2. Normalize and group them into canonical product candidates.
3. Score each candidate as `pass | warn | fail`.
4. Return results via API or CLI.

This is intentionally close to the log pattern you shared (`Candidate JSON` + constrained JSON output).

---

## 2) End-to-end flow

```text
simulatedData.ts
   -> etl.ts (normalize + gpid + price_stats aggregation)
   -> pipeline.ts (iterate candidates)
   -> scorer.ts (heuristic or OpenAI json_object scorer)
   -> routes.ts (/v1/deal-quality/poc/*) OR poc.ts (CLI)
```

Route mount:

```text
app.ts -> app.use("/v1/deal-quality", dealQualityRouter)
```

---

## 3) How to run

### CLI

```bash
npm run poc:deal-quality -w @app/api
npm run poc:deal-quality -w @app/api -- --provider=heuristic --limit=3
npm run poc:deal-quality -w @app/api -- --provider=openai --model=gpt-4.1-mini --limit=3
```

### API

1. `GET /v1/deal-quality/poc/simulated`  
   Returns simulated source rows.
2. `POST /v1/deal-quality/poc/run`  
   Body example:
   ```json
   {
     "provider": "heuristic",
     "limit": 3
   }
   ```

---

## 4) Line-by-line code walkthrough (reference)

> Note: line numbers below match the current repository state and may shift as files change.

## 4.1 `apps/api/src/modules/dealQuality/types.ts`

- **L1**: `DealStatus` union type (`pass | warn | fail`).
- **L3-L14**: `RawMenuListing` input shape from ingestion.
- **L16-L24**: `CandidateSample` per-store sample row.
- **L26-L35**: `CandidatePriceStats` aggregate stats across stores.
- **L37-L46**: `DealCandidate` canonical item sent for scoring.
- **L48-L54**: `DealQualityResult` strict output contract.
- **L56-L59**: `ScoredDealCandidate` joins candidate + evaluation.

## 4.2 `apps/api/src/modules/dealQuality/simulatedData.ts`

- **L3-L92**: `BASE_SIMULATED_LISTINGS` (seed records based on your logs + synthetic edge cases).
- **L94**: `SIMULATED_DATA_MULTIPLIER = 100`.
- **L96-L100**: `shiftIsoTimestamp` helper to create distinct scrape times per batch.
- **L102-L114**: `replicateListings` duplicates base rows `multiplier` times; adds `?snapshot=` suffix and shifted timestamps.
- **L116**: `simulatedListings` final generated dataset (`8 * 100 = 800` rows).

## 4.3 `apps/api/src/modules/dealQuality/etl.ts`

- **L4-L12**: Internal `NormalizedListing` structure used during transform.
- **L14-L20**: `normalizeText` (lowercase + punctuation cleanup + compact spaces).
- **L22-L29**: `median` helper for price stats.
- **L31-L40**: `detectCategory` infers `preroll`, `vape`, or default `flower`.
- **L42-L69**: `parseWeightGrams`
  - Handles `5pk x 0.5g`
  - Handles `0.5g x 5`
  - Falls back to largest `Xg` token
  - Defaults to `1` if no match.
- **L71-L79**: `parseBrand` from `brand_hint` or first two title words.
- **L81-L102**: `parseStrain`
  - Strips brand prefix when present
  - Removes noise tokens (`indica`, `thc 26`, promo text)
  - Returns cleaned strain string.
- **L104-L108**: `generateGpid` via SHA-256 hash of normalized identity parts.
- **L110-L134**: `normalizeListing` converts one raw row into normalized row + sample object.
- **L136-L179**: `transformListingsToCandidates`
  - Group rows by `gpid`
  - Build `samples`
  - Compute `min/median/max`, `store_count`, `latest_seen`
  - Return sorted candidate list.

## 4.4 `apps/api/src/modules/dealQuality/prompt.ts`

- **L3**: system prompt string (Phi identity style).
- **L5-L13**: quality instructions and strict output schema requirements.
- **L15-L20**: `buildDealQualityPrompt(candidate)` returns `{system, user}` prompt pair.

## 4.5 `apps/api/src/modules/dealQuality/scorer.ts`

- **L8**: snake_case regex for `reason_codes`.
- **L10-L16**: Zod schema enforcing strict output JSON shape.
- **L18-L21**: scoring options type (`heuristic` or `openai`, optional model).
- **L23-L25**: `clamp` helper for [0, 1] ranges.
- **L27-L95**: `scoreWithHeuristics`
  - Collects fail/warn reasons from rule checks.
  - Chooses status precedence (`fail` > `warn` > `pass`).
  - Computes numeric `score` and `confidence`.
  - Returns final JSON-compatible result.
- **L97-L121**: `scoreWithOpenAI`
  - Builds prompt
  - Calls OpenAI with `response_format: { type: "json_object" }`
  - Parses response
  - Validates with Zod schema.
- **L123-L134**: `scoreDealCandidate` dispatcher by provider.

## 4.6 `apps/api/src/modules/dealQuality/pipeline.ts`

- **L6-L8**: pipeline options (`provider`, optional `model`, optional `limit`).
- **L10-L16**: pipeline run output type.
- **L18-L42**: `runDealQualityPipeline`
  - ETL transform all simulated rows to candidates
  - Apply `limit`
  - Score each selected candidate
  - Return counts + result list.

## 4.7 `apps/api/src/modules/dealQuality/routes.ts`

- **L6-L10**: request body validation schema for `/poc/run`.
- **L12**: create Express router.
- **L14-L20**: `GET /poc/simulated` returns source feed.
- **L22-L35**: `POST /poc/run`
  - Validate request
  - Execute pipeline
  - Return JSON result or error message.

## 4.8 `apps/api/src/modules/dealQuality/poc.ts`

- **L3-L30**: parse CLI flags (`--provider`, `--limit`, `--model`).
- **L32-L36**: `main()` runs pipeline and prints pretty JSON.
- **L38**: top-level invocation.

## 4.9 `apps/api/src/app.ts`

- **L12**: imports `dealQualityRouter`.
- **L30**: mounts it under `/v1/deal-quality`.

---

## 5) Production architecture (simple version)

For production, keep these stages separate:

1. **Ingestion layer**
   - Pulls raw menu rows from partner feeds/APIs.
2. **Raw storage**
   - Stores unmodified payloads for traceability.
3. **Normalization layer (ETL)**
   - Converts messy text into canonical fields.
4. **Identity resolution**
   - Generates/maintains canonical product IDs (`gpid`).
5. **LLM/rules evaluation**
   - Writes quality decision snapshots.
6. **Serving layer**
   - API for moderation tools, publishing services, dashboards.

Recommended data entities:

1. `raw_listings` (append-only source records)
2. `normalized_offers` (cleaned store-level offers)
3. `canonical_products` (deduplicated product identity)
4. `quality_evaluations` (model/rules outputs with versioning)

---

## 6) What Prisma is (and why it matters)

**Prisma is your TypeScript database toolkit/ORM** for PostgreSQL in this repo.

In plain words:

1. You define models once in `schema.prisma`.
2. Prisma generates a typed client (`prisma.*`) for queries.
3. Prisma migrations create/update database tables safely.

So instead of raw SQL everywhere, you write:

```ts
await prisma.qualityEvaluation.create({ data: { ... } });
```

Prisma translates that to SQL and gives compile-time safety.

In your repo, Prisma already stores auth/chat tables (`User`, `Conversation`, `Message`).  
For productionizing this PoC, add new Prisma models for the four entities above.

---

## 7) How to evolve this PoC to production

1. Move simulated source to a real ingestion job.
2. Persist raw + normalized + canonical + evaluation layers via Prisma models.
3. Add batch IDs and pipeline run IDs for observability.
4. Add model/version fields in evaluations for auditability.
5. Add retry queue + dead-letter handling for failed records.
6. Add monitoring: throughput, latency, fail/warn rates, drift checks.
7. Add approval workflow for `warn/fail` cases before consumer publishing.

