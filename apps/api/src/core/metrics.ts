import type { NextFunction, Request, Response } from "express";
import { Counter, Histogram, Registry, collectDefaultMetrics } from "prom-client";

export const metricsRegistry = new Registry();
collectDefaultMetrics({ register: metricsRegistry });

export const llmLatencyHistogram = new Histogram({
  name: "llm_latency_seconds",
  help: "Latency of LLM responses",
  registers: [metricsRegistry],
  buckets: [0.2, 0.5, 1, 2, 5, 10, 20],
});

export const llmTokenCounter = new Counter({
  name: "llm_streamed_tokens_total",
  help: "Total number of streamed output tokens",
  registers: [metricsRegistry],
});

const httpDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request latency",
  labelNames: ["method", "route", "status"] as const,
  registers: [metricsRegistry],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});

const httpCounter = new Counter({
  name: "http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status"] as const,
  registers: [metricsRegistry],
});

export function httpMetricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : req.path;
    const status = String(res.statusCode);
    const duration = Number(process.hrtime.bigint() - started) / 1_000_000_000;

    httpDuration.labels(req.method, route, status).observe(duration);
    httpCounter.labels(req.method, route, status).inc(1);
  });

  next();
}
