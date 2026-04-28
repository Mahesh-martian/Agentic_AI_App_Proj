import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default("postgresql://app:app@localhost:5432/app"),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_TIMEOUT_MS: z.coerce.number().default(30000),
  AGENT_MODE: z.enum(["deterministic", "llm"]).default("deterministic"),
  TENANT_POLICY_FILE: z.string().default("./apps/api/config/policies/tenants.yaml"),
  JWT_SECRET: z.string().min(32).default("replace-this-with-a-32-char-minimum-secret"),
  JWT_EXPIRES_IN: z.string().default("1d"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().default(120),
  CHAT_RATE_LIMIT_MAX: z.coerce.number().default(20),
  BOT_MAX_REQUESTS_PER_MINUTE: z.coerce.number().default(90),
  MODERATION_ENABLED: z.coerce.boolean().default(true),
  PROMPT_INJECTION_BLOCK_MODE: z.coerce.boolean().default(true),
  OTEL_ENABLED: z.coerce.boolean().default(true),
  OTEL_SERVICE_NAME: z.string().default("realtime-genai-api"),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().default("http://localhost:4318/v1/traces"),
  SECRET_PROVIDER: z.enum(["env", "aws", "gcp", "vault"]).default("env"),
  AWS_REGION: z.string().default("us-east-1"),
  GCP_PROJECT_ID: z.string().optional(),
  VAULT_ENDPOINT: z.string().optional(),
  VAULT_TOKEN: z.string().optional(),
  VAULT_SECRET_PATH: z.string().default("secret/data/genai"),
  QUEUE_ENABLED: z.coerce.boolean().default(true),
});

export const env = envSchema.parse(process.env);
