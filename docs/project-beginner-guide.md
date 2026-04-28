# Project Beginner Guide (Entire Repository)

This guide explains the **full project** in beginner-friendly terms:

1. What each layer does
2. How requests move end-to-end
3. How each key file works (line-by-line reference style)
4. How to think about production architecture

---

## 1) Big-picture architecture

```text
apps/web (React + Vite)
   -> calls API over HTTP
apps/api (Express + TypeScript)
   -> auth, chat streaming, agent runtime, jobs, health, PoC modules
   -> PostgreSQL via Prisma
   -> Redis for limits + memory + approvals + queue
packages/shared (Zod contracts)
infra/* (docker, observability, terraform, CI/CD)
```

Monorepo layout:

```text
apps/
  api/
  web/
packages/
  shared/
infra/
tests/
.github/workflows/
```

---

## 2) Main runtime flows

## 2.1 Auth flow

1. Web posts `email/password` to `/v1/auth/register` or `/v1/auth/login`.
2. API writes/reads user in PostgreSQL.
3. API returns JWT with `tenantId`, `role`, and `scopes`.
4. Web stores token in memory and uses it for protected endpoints.

## 2.2 Chat streaming flow (SSE)

1. Web posts to `/v1/chat/stream` with bearer token.
2. API validates prompt + rate limits + safety checks.
3. API loads conversation history from Prisma.
4. API calls OpenAI streaming API.
5. API emits `data: {"type":"token","token":"..."}` chunks over SSE.
6. API saves assistant response and emits `done` event with IDs.

## 2.3 Agent flow (planner/executor/critic)

1. Web/client calls `/v1/agent/run` with goal.
2. Runtime builds plan (deterministic or LLM).
3. Runtime authorizes tool by role + scopes + tenant policy.
4. Sensitive tools create approval request instead of executing immediately.
5. Client approves/rejects via approval endpoints.
6. Runtime resumes and executes approved step.

## 2.4 Async jobs flow

1. Client calls `/v1/jobs/tool-call`.
2. API enqueues BullMQ job in Redis.
3. Worker consumes job and runs OpenAI call.
4. Client polls `/v1/jobs/:jobId` for status/result.

## 2.5 Deal-quality PoC flow

1. Simulated listing feed is generated.
2. ETL normalizes rows and builds canonical candidates (`gpid`).
3. Scorer returns `pass/warn/fail` decision.
4. Results exposed via `/v1/deal-quality/poc/*` or CLI.

---

## 3) Root and workspace files

> Note: line numbers below match the current snapshot and may move as files change.

## 3.1 `package.json` (root)

- **L1-L8**: Monorepo metadata + npm workspaces (`apps/*`, `packages/*`).
- **L9-L18**: Cross-workspace scripts for dev/build/lint/typecheck/test plus load/eval helpers.

## 3.2 `tsconfig.base.json`

- **L1-L13**: Shared TypeScript compiler defaults used by all packages.

## 3.3 `docker-compose.yml`

- **L1-L20**: PostgreSQL + Redis local services.
- **L21-L37**: API container wiring and env overrides.
- **L38-L52**: Worker container running queue processor.
- **L53-L64**: Web container on nginx.
- **L65-L95**: OTEL collector, Prometheus, Grafana.
- **L96-L98**: Persistent volume for Postgres.

---

## 4) API application (`apps/api`)

## 4.1 `src/server.ts`

- **L1-L4**: Imports env/logger/app/tracing.
- **L6-L11**: Starts tracing and HTTP server.
- **L13-L27**: Graceful shutdown handlers for SIGINT/SIGTERM.

## 4.2 `src/app.ts`

- **L1-L14**: Imports security middlewares + all feature routers.
- **L16-L25**: Global middleware stack (helmet, cors, json, logging, metrics, rate-limit, abuse guard).
- **L27-L32**: Route mounting under `/v1/*`.
- **L34**: Returns configured Express app.

## 4.3 `src/core/env.ts`

- **L1-L4**: Loads `.env`.
- **L6-L35**: Strong env schema (Zod) with defaults.
- **L37**: Exports validated `env` object.

## 4.4 `src/core/logger.ts`

- **L1-L2**: Pino + env imports.
- **L4-L15**: Pretty logs in non-prod, plain JSON logs in prod.

## 4.5 `src/core/metrics.ts`

- **L4-L5**: Prometheus registry + default process metrics.
- **L7-L18**: Custom LLM latency/token counters.
- **L20-L33**: HTTP duration + total-request metrics.
- **L35-L47**: Middleware that records HTTP metrics on response finish.

## 4.6 `src/core/db.ts`

- **L1-L3**: Prisma client singleton export.

## 4.7 `src/core/redis.ts`

- **L1-L4**: Redis client singleton from `REDIS_URL`.

## 4.8 `src/core/openai.ts`

- **L4-L14**: Lazy-initialized OpenAI client using secret-provider-backed API key.

## 4.9 `src/core/auth.ts`

- **L6-L14**: Request type augmented with authenticated user claims.
- **L16-L20**: JWT signer utility.
- **L22-L49**: Bearer auth middleware + token verification + default claim fallback.

## 4.10 `src/core/security.ts`

- **L6-L12**: Global API limiter.
- **L14-L21**: Chat-specific limiter.
- **L23-L27**: Prompt abuse pattern detector.
- **L29-L54**: Bot-abuse guard using user-agent checks + Redis request window.

## 4.11 `src/core/secrets.ts`

- **L6-L12**: In-memory secret cache.
- **L16-L45**: Secret resolution by provider (`env`, `aws`, `gcp`, `vault`).
- **L47-L53**: Error on unresolved secret and cache set on success.

## 4.12 `src/core/resilience.ts`

- **L4-L8**: Circuit breaker thresholds/timeouts.
- **L10-L25**: Wrapper combining circuit breaker + exponential retry.

## 4.13 `src/core/queue.ts`

- **L4-L8**: BullMQ Redis connection config.
- **L9-L20**: Queue singleton + typed payload + worker factory.

## 4.14 `src/core/tracing.ts`

- **L8-L20**: Starts OTEL SDK with OTLP exporter and node auto-instrumentation.
- **L22-L28**: Clean shutdown for tracing SDK.

---

## 5) API feature modules

## 5.1 Auth module — `src/modules/auth/routes.ts`

- **L8-L11**: Input schema for register/login.
- **L15-L18**: Tenant ID derivation from email domain.
- **L20-L44**: Role/scope derivation logic.
- **L46-L76**: Register endpoint (validate, dedupe, hash password, insert, sign token).
- **L78-L105**: Login endpoint (validate, verify hash, sign token).

## 5.2 Chat module — `src/modules/chat/routes.ts`

- **L12-L15**: Chat request schema.
- **L19-L114**: Streaming endpoint:
  - validates input
  - enforces safety
  - creates/loads conversation
  - stores user message
  - streams OpenAI output as SSE token events
  - stores assistant message and emits done event
- **L116-L124**: Conversation list endpoint.

## 5.3 Jobs module — `src/modules/jobs/routes.ts`

- **L6-L8**: Job payload schema.
- **L12-L24**: Enqueue tool-call job endpoint.
- **L26-L39**: Job status/result endpoint.

## 5.4 Health module — `src/modules/health/routes.ts`

- **L8-L10**: Liveness endpoint.
- **L12-L20**: Readiness endpoint (Postgres + Redis checks).
- **L22-L25**: Prometheus metrics endpoint.

## 5.5 Safety module — `src/modules/safety/guard.ts`

- **L5-L7**: Prompt schema.
- **L9-L15**: Prompt-injection regex patterns.
- **L17-L36**: Safety gate combining regex block mode + OpenAI moderation.

---

## 6) Agent subsystem

## 6.1 `src/core/agent/types.ts`

- **L1-L72**: Shared types: roles, claims, plan structures, tool policy model, approval/memory models, run statuses.

## 6.2 `src/core/agent/toolRegistry.ts`

- **L3-L14**: Tool definition contract.
- **L16-L34**: Registry map with register/get/list.
- **L36-L85**: Default tool set:
  - `knowledge_lookup` (non-sensitive)
  - `send_email` (sensitive + approval)
  - `database_write` (sensitive + admin only)

## 6.3 `src/core/agent/policy.ts`

- **L3-L15**: Applies tenant-specific tool policy overrides.
- **L17-L31**: Authorizes by role + required scopes.

## 6.4 `src/core/agent/tenantPolicy.ts`

- **L7-L33**: Zod validation schema for tenant policy YAML.
- **L34-L44**: In-memory policy store.
- **L46-L84**: File-backed store with periodic reload + path resolution.
- **L86-L97**: Default policy-store builder using env-configured path.
- **L99-L101**: Role-scope helper.

## 6.5 `src/core/agent/embeddings.ts`

- **L1-L8**: Lightweight deterministic text-to-vector helper.
- **L10-L16**: Cosine similarity.
- **L18-L32**: Vectorization + top-K similarity ranker.

## 6.6 `src/core/agent/stores.ts`

- **L6-L16**: Interfaces for approval and memory stores.
- **L19-L47**: In-memory approval store.
- **L49-L90**: Redis approval store.
- **L92-L121**: In-memory memory store (episodic + semantic + vector layers).
- **L123-L166**: Redis memory store with analogous recall behavior.

## 6.7 `src/core/agent/llm.ts`

- **L5-L13**: Planner JSON schema.
- **L15-L40**: LLM planner helper with strict JSON output.
- **L42-L60**: LLM critic helper.
- **L62-L80**: LLM execution helper for knowledge responses.

## 6.8 `src/core/agent/runtime.ts`

- **L10-L19**: Goal-to-tool heuristic for deterministic planner mode.
- **L21-L32**: Runtime constructor + default wiring.
- **L33-L47**: Tool listing with tenant-aware authorization.
- **L49-L52**: Approval retrieval helper.
- **L53-L66**: Deterministic plan builder.
- **L68-L90**: Main run flow (memory recall -> plan -> execute -> critique -> remember).
- **L92-L122**: Approval resume + decision update.
- **L124-L141**: Deterministic + LLM critique selection.
- **L143-L172**: Deterministic vs LLM plan selection with fallback.
- **L174-L188**: Plan-step execution loop.
- **L190-L242**: Single-step execution: policy, approval gating, LLM fallback, tool execution.

## 6.9 `src/modules/agent/routes.ts`

- **L8-L14**: Input schemas.
- **L16**: Runtime wiring with Redis-backed stores.
- **L20-L29**: List authorized tools endpoint.
- **L31-L48**: Run endpoint.
- **L50-L62**: Approval decision endpoint.
- **L64-L71**: Approval status endpoint.
- **L73-L81**: Resume after approval endpoint.

## 6.10 `src/modules/agent/evals.ts`

- **L4-L21**: Eval cases for knowledge and sensitive actions.
- **L23-L48**: Runs eval suite, calculates score, exits non-zero on failure.

---

## 7) Deal-quality PoC subsystem

## 7.1 `src/modules/dealQuality/types.ts`

- **L1-L59**: Domain models for raw listings, normalized candidates, evaluation outputs.

## 7.2 `src/modules/dealQuality/simulatedData.ts`

- **L3-L92**: Base synthetic listing rows.
- **L94**: Multiplier to scale source volume (`100`).
- **L96-L114**: Timestamp-shifted replication helper.
- **L116**: Final simulated source array.

## 7.3 `src/modules/dealQuality/etl.ts`

- **L14-L20**: Text normalization.
- **L31-L40**: Category/form detection.
- **L42-L69**: Weight parser (`5pk x 0.5g`, `0.5g x 5`, fallback tokens).
- **L71-L79**: Brand extraction.
- **L81-L102**: Strain cleanup and noise removal.
- **L104-L108**: Canonical hash (`gpid`) generation.
- **L136-L179**: Group/aggregate listings into candidates.

## 7.4 `src/modules/dealQuality/prompt.ts`

- **L3-L13**: System + strict reviewer instruction text.
- **L15-L20**: Prompt builder returning `{system,user}`.

## 7.5 `src/modules/dealQuality/scorer.ts`

- **L10-L16**: Output schema validation.
- **L27-L95**: Heuristic scoring logic.
- **L97-L121**: OpenAI JSON scoring path.
- **L123-L134**: Provider switch (`heuristic` or `openai`).

## 7.6 `src/modules/dealQuality/pipeline.ts`

- **L10-L16**: Pipeline result shape.
- **L18-L42**: ETL + optional candidate limit + scoring loop.

## 7.7 `src/modules/dealQuality/routes.ts`

- **L6-L10**: Request schema.
- **L14-L20**: Simulated-feed endpoint.
- **L22-L35**: Run-pipeline endpoint.

## 7.8 `src/modules/dealQuality/poc.ts`

- **L3-L30**: CLI arg parser.
- **L32-L38**: Pipeline execution and pretty JSON output.

---

## 8) Worker

## 8.1 `src/workers/toolWorker.ts`

- **L6-L9**: Exits early if queue disabled.
- **L11-L23**: Worker processor calling OpenAI non-stream completions.
- **L25-L31**: Completion/failure logging hooks.

---

## 9) API tests

## 9.1 `src/modules/health/routes.test.ts`

- **L6-L17**: Mocks DB/Redis dependencies.
- **L20-L28**: Verifies `/v1/health/live`.

## 9.2 `src/modules/safety/guard.test.ts`

- **L4-L10**: Verifies injection prompt is blocked.

## 9.3 `src/modules/agent/runtime.test.ts`

- **L21-L86**: Covers:
  - non-sensitive success path
  - approval-required path + resume
  - policy denial path
  - tenant override enforcement path

## 9.4 `src/modules/dealQuality/etl.test.ts`

- **L5-L16**: Verifies ETL grouping, weight parsing, and store-level aggregation.

## 9.5 `src/modules/dealQuality/routes.test.ts`

- **L6-L25**: Verifies pipeline endpoint and output contract fields.

## 9.6 `tests/api/health.integration.test.ts`

- **L5-L12**: Integration check against app-level health route.

## 9.7 `tests/api/safety.unit.test.ts`

- **L4-L10**: Additional safety guard unit check.

## 9.8 `tests/load/chat-stream.js`

- **L4-L11**: k6 load profile (VUs, duration, thresholds).
- **L13-L25**: Posts to chat stream endpoint with JWT header and validates response status.

---

## 10) Web application (`apps/web`)

## 10.1 `src/main.tsx`

- **L1-L10**: React app bootstrap with strict mode and global stylesheet.

## 10.2 `src/App.tsx`

- **L10-L16**: UI state for auth, chat, conversation, stream status.
- **L22-L25**: Auth handler (login/register).
- **L27-L58**: Prompt submit + streaming token append logic.
- **L60-L120**: UI for login/register and realtime chat composer/history.

## 10.3 `src/lib/api.ts`

- **L1**: API base URL from env fallback.
- **L3-L29**: `login` and `register` HTTP helpers.
- **L31-L82**: `streamPrompt` SSE parser that handles `token` and `done` events.

## 10.4 `src/styles.css`

- **L1-L9**: Theme variables.
- **L15-L21**: Global body styling.
- **L23-L209**: Layout, panel, message, composer, responsive rules, and animations.

## 10.5 Build/config files

- `apps/web/package.json`:
  - scripts for `dev`, `build`, `preview`, `typecheck`.
  - React + Vite dependencies.
- `apps/web/tsconfig.json`:
  - React JSX + Vite types + path alias.
- `apps/web/vite.config.ts`:
  - React plugin and dev port config.
- `apps/web/Dockerfile`:
  - multi-stage web build and nginx runtime.

---

## 11) Shared package (`packages/shared`)

## 11.1 `packages/shared/src/index.ts`

- **L3-L8**: Shared chat request schema/type.
- **L10-L23**: Shared stream chunk schemas/types.

## 11.2 Package config

- `packages/shared/package.json`:
  - build output wiring (`dist/index.js`, `dist/index.d.ts`).
- `packages/shared/tsconfig.json`:
  - emits compiled shared package artifacts.

---

## 12) Data model (Prisma)

## 12.1 `apps/api/prisma/schema.prisma`

- **L1-L8**: Prisma generator and PostgreSQL datasource.
- **L10-L16**: `User` model.
- **L18-L28**: `Conversation` model with user relation and index.
- **L30-L39**: `Message` model with conversation relation and index.
- **L41-L44**: `MessageRole` enum.

Current production-style relational model:

1. `User` -> `Conversation` (1:N)
2. `Conversation` -> `Message` (1:N)

---

## 13) Ops, observability, deployment

## 13.1 Env template — `apps/api/.env.example`

- Declares app runtime knobs: DB/Redis/OpenAI/JWT/rate-limits/safety/OTEL/secret-provider/queue.

## 13.2 API container — `apps/api/Dockerfile`

- Multi-stage build:
  1. install deps
  2. build shared + generate prisma + build api
  3. copy runtime artifacts and start `server.js`

## 13.3 Nginx config — `infra/nginx/default.conf`

- SPA fallback to `index.html` for client-side routing.

## 13.4 OpenTelemetry — `infra/otel/otel-collector.yaml`

- Receives OTLP over HTTP/gRPC and exports traces to logging (baseline config).

## 13.5 Prometheus — `infra/prometheus/prometheus.yml`

- Scrapes API metrics endpoint `/v1/health/metrics`.

## 13.6 Alerts — `infra/prometheus/alerts.yml`

- `HighErrorRate` and `HighLlmLatencyP95` warning alerts.

## 13.7 Grafana provisioning

- `infra/grafana/provisioning/datasources/datasource.yml`: Prometheus datasource wiring.
- `infra/grafana/provisioning/dashboards/dashboard.yml`: auto-load dashboard files.
- `infra/grafana/dashboards/genai-slo.json`: p95 latency + streamed tokens dashboard panels.

## 13.8 Terraform — `infra/terraform/aws-multiregion/*`

- `versions.tf`: provider/version constraints.
- `providers.tf`: primary + aliased secondary AWS providers.
- `variables.tf`: project/region/db credentials vars.
- `main.tf`: Aurora global cluster + managed Redis baseline.
- `README.md`: runbook for init/plan/apply/outputs.
- `backend.hcl.example` and `terraform.tfvars.example`: templates for state and variables.

## 13.9 AWS deploy helpers

- `infra/deploy/aws/SECRETS.md`: required secret names + IAM guidance.
- `infra/deploy/aws/api.env.production.example`: production env template.

## 13.10 CI/CD workflows

- `.github/workflows/ci.yml`:
  - checkout -> setup node -> install -> lint -> typecheck -> test -> build.
- `.github/workflows/deploy-aws.yml`:
  - OIDC auth to AWS -> terraform init/fmt/validate/plan/apply.

---

## 14) How to reason about production storage in this project

Today, core persisted entities are:

1. `User`
2. `Conversation`
3. `Message`

For productionizing the deal-quality domain, add new tables (through Prisma):

1. `raw_listings` (append-only ingestion snapshots)
2. `normalized_offers` (cleaned per-store rows)
3. `canonical_products` (deduped `gpid` identity)
4. `quality_evaluations` (pass/warn/fail with model/rules version)

That pattern gives:

1. auditability (raw preserved)
2. deterministic ETL replay
3. stable serving entities
4. evaluation traceability/versioning

---

## 15) Beginner execution checklist

1. `npm install`
2. `cp apps/api/.env.example apps/api/.env`
3. set `OPENAI_API_KEY` and `JWT_SECRET`
4. `docker compose up -d postgres redis`
5. `npm run prisma:migrate -w @app/api`
6. `npm run prisma:generate -w @app/api`
7. `npm run dev`
8. open web UI and test auth + streaming chat

Optional:

1. `npm run dev:worker`
2. `docker compose up -d otel-collector prometheus grafana`
3. `npm run poc:deal-quality -w @app/api`

