import { Router } from "express";
import { prisma } from "../../core/db.js";
import { redis } from "../../core/redis.js";
import { metricsRegistry } from "../../core/metrics.js";

export const healthRouter = Router();

healthRouter.get("/live", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

healthRouter.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    res.status(200).json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "degraded" });
  }
});

healthRouter.get("/metrics", async (_req, res) => {
  res.set("Content-Type", metricsRegistry.contentType);
  res.end(await metricsRegistry.metrics());
});
