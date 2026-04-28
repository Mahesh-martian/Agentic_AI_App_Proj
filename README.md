# Realtime Production-Grade GenAI App

This repository is a production-oriented GenAI application scaffold for realtime chat use cases.

## What it includes

- Monorepo using npm workspaces.
- API (`apps/api`) built with Express + TypeScript.
- Token streaming over SSE for realtime responses.
- OpenAI integration with configurable model.
- JWT auth (register/login).
- PostgreSQL persistence with Prisma.
- Redis connectivity for cache/queue extensions.
- Global and chat-specific rate limiting.
- Bot abuse controls (user-agent validation + Redis abuse window).
- Prompt safety guard (prompt injection detection + OpenAI moderation).
- Retry + circuit breaker wrapper for LLM provider calls.
- OpenTelemetry tracing with OTLP exporter support.
- Secret manager integration modes: env, AWS Secrets Manager, GCP Secret Manager, Vault.
- Background worker queue (BullMQ) for async tool-call jobs.
- Agent runtime with planner-executor-critic loop.
- Tool registry with sensitive-action policy gating.
- Runtime-selectable planner/executor mode (`AGENT_MODE=deterministic|llm`).
- RBAC + scope policy engine for tool authorization.
- Human-in-the-loop approval endpoints for sensitive tool execution.
- Memory architecture: episodic, semantic, and vector recall layers.
- Health endpoints (`/live`, `/ready`) and Prometheus metrics (`/metrics`).
- Prometheus alert rules and Grafana SLO dashboard provisioning.
- Frontend (`apps/web`) with Vite + React + progressive token rendering.
- Dockerfiles and Docker Compose for local production-style deployment.
- Terraform templates for multi-region AWS baseline (Aurora global cluster + managed Redis).
- CI workflow for lint, typecheck, test, and build.

## Quick start

### 1) Prerequisites

- Node.js 20+
- npm 9+
- Docker (optional but recommended)

### 2) Install dependencies

```bash
npm install
```

### 3) Configure environment

Copy and update env values:

```bash
cp apps/api/.env.example apps/api/.env
```

Set at minimum:

- `OPENAI_API_KEY`
- `JWT_SECRET` (32+ chars)

### 4) Start database and redis

```bash
docker compose up -d postgres redis
```

### 5) Run Prisma migration

```bash
npm run prisma:migrate -w @app/api
npm run prisma:generate -w @app/api
```

### 6) Start app

```bash
npm run dev
```

- API: `http://localhost:4000`
- Web: `http://localhost:5173`

Optional worker:

```bash
npm run dev:worker
```

Optional observability stack:

```bash
docker compose up -d otel-collector prometheus grafana
```

- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

## API endpoints

- `POST /v1/auth/register`
- `POST /v1/auth/login`
- `POST /v1/chat/stream` (authenticated, SSE)
- `GET /v1/chat/conversations` (authenticated)
- `POST /v1/jobs/tool-call` (authenticated, async queue)
- `GET /v1/jobs/:jobId` (authenticated, async queue status)
- `GET /v1/agent/tools` (authenticated)
- `POST /v1/agent/run` (authenticated)
- `GET /v1/agent/approval/:approvalId` (authenticated)
- `POST /v1/agent/approval/:approvalId` (authenticated, approve/reject)
- `POST /v1/agent/resume/:approvalId` (authenticated)
- `GET /v1/deal-quality/poc/simulated`
- `POST /v1/deal-quality/poc/run`
- `GET /v1/health/live`
- `GET /v1/health/ready`
- `GET /v1/health/metrics`

## Secret manager modes

- `SECRET_PROVIDER=env`: reads from process environment.
- `SECRET_PROVIDER=aws`: reads secret by name from AWS Secrets Manager.
- `SECRET_PROVIDER=gcp`: reads `projects/<project>/secrets/<name>/versions/latest`.
- `SECRET_PROVIDER=vault`: reads `VAULT_SECRET_PATH` key-value entries.

## Agent authorization model

- JWT includes `role` and `scopes` claims.
- JWT includes `tenantId` claim (derived from email domain).
- Role defaults are derived during login/register:
	- `@admin.local` -> `admin`
	- emails containing `operator` -> `operator`
	- otherwise -> `user`
- Tool policies enforce both role and required scopes.
- Sensitive tools also require human approval before execution.

Tenant policy configuration:

- Policy file location is controlled by `TENANT_POLICY_FILE`.
- Default file: `apps/api/config/policies/tenants.yaml`.
- You can override role scopes and tool policies per tenant without code changes.
- Runtime reloads policy file periodically, so permission changes can be rolled out quickly.

Set planner mode:

```bash
AGENT_MODE=deterministic
# or
AGENT_MODE=llm
```

## Testing and load

Run API unit/integration tests:

```bash
npm run test -w @app/api
```

Run cannabis deal-quality PoC (simulated ETL + LLM-style scoring):

```bash
npm run poc:deal-quality -w @app/api
```

Optional OpenAI-backed scoring (instead of heuristic scoring):

```bash
npm run poc:deal-quality -w @app/api -- --provider=openai --model=gpt-4.1-mini --limit=3
```

Detailed beginner reference (flow + line-by-line code walkthrough):

- `docs/deal-quality-poc-beginner-guide.md`
- `docs/project-beginner-guide.md`

Run agent evaluation harness:

```bash
npm run eval:agent
```

Run load profile (requires k6 + valid JWT token):

```bash
API_URL=http://localhost:4000 JWT_TOKEN=<token> npm run load:test
```

## Multi-region infrastructure

Terraform templates are available in `infra/terraform/aws-multiregion`.
They provide a starting point for:

- AWS Aurora PostgreSQL global cluster.
- Managed Redis replication group with automatic failover.

Execution-ready files included:

- `infra/terraform/aws-multiregion/backend.hcl.example`
- `infra/terraform/aws-multiregion/terraform.tfvars.example`
- `infra/terraform/aws-multiregion/README.md`
- `.github/workflows/deploy-aws.yml`
- `infra/deploy/aws/api.env.production.example`
- `infra/deploy/aws/SECRETS.md`

## AWS deployment path

1. Prepare terraform backend and variables.

- Copy `infra/terraform/aws-multiregion/backend.hcl.example` to `infra/terraform/aws-multiregion/backend.hcl`.
- Copy `infra/terraform/aws-multiregion/terraform.tfvars.example` to `infra/terraform/aws-multiregion/terraform.tfvars`.

2. Plan/apply infrastructure.

- Run in `infra/terraform/aws-multiregion`:
	- `terraform init -backend-config=backend.hcl`
	- `terraform plan -var-file=terraform.tfvars -out=tfplan`
	- `terraform apply tfplan`

3. Configure runtime secrets.

- Follow `infra/deploy/aws/SECRETS.md` and create required Secrets Manager secrets.

4. Configure production env template.

- Start from `infra/deploy/aws/api.env.production.example` and replace endpoints.

5. Use GitHub Actions deploy workflow.

- Create repository secret `AWS_GITHUB_OIDC_ROLE_ARN`.
- Add `backend.hcl` and `terraform.tfvars` via secure CI variables or repository environment secrets.
- Run `Deploy AWS Multi-Region` with `apply=true` for change rollout.

## Docker full stack

```bash
docker compose up --build
```

This starts web + api + worker + postgres + redis + otel-collector + prometheus + grafana.
