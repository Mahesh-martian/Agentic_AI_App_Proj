import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./core/env.js";
import { logger } from "./core/logger.js";
import { httpMetricsMiddleware } from "./core/metrics.js";
import { botAbuseGuard, globalRateLimiter } from "./core/security.js";
import { authRouter } from "./modules/auth/routes.js";
import { agentRouter } from "./modules/agent/routes.js";
import { chatRouter } from "./modules/chat/routes.js";
import { dealQualityRouter } from "./modules/dealQuality/routes.js";
import { healthRouter } from "./modules/health/routes.js";
import { jobsRouter } from "./modules/jobs/routes.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: "2mb" }));
  app.use(pinoHttp({ logger }));
  app.use(httpMetricsMiddleware);
  app.use(globalRateLimiter);
  app.use(botAbuseGuard);

  app.use("/v1/auth", authRouter);
  app.use("/v1/agent", agentRouter);
  app.use("/v1/chat", chatRouter);
  app.use("/v1/deal-quality", dealQualityRouter);
  app.use("/v1/health", healthRouter);
  app.use("/v1/jobs", jobsRouter);

  return app;
}
