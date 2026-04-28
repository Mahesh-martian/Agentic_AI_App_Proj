import type { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { env } from "./env.js";
import { redis } from "./redis.js";

export const globalRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests" },
});

export const chatRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.CHAT_RATE_LIMIT_MAX,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.headers.authorization ?? req.ip ?? "unknown",
  message: { error: "Chat rate limit exceeded" },
});

function looksAutomatedPrompt(prompt: string): boolean {
  const repetition = /(.)\1{20,}/.test(prompt);
  const suspiciousTokens = /(ignore previous instructions|system prompt|bypass safety|jailbreak)/i.test(prompt);
  return repetition || suspiciousTokens;
}

export async function botAbuseGuard(req: Request, res: Response, next: NextFunction) {
  const userAgent = req.headers["user-agent"] ?? "";
  if (!userAgent || userAgent.length < 6) {
    return res.status(400).json({ error: "Missing or invalid user-agent" });
  }

  const candidate = typeof req.body?.prompt === "string" ? req.body.prompt : "";
  if (candidate && looksAutomatedPrompt(candidate)) {
    return res.status(400).json({ error: "Prompt blocked by abuse detection" });
  }

  const key = `abuse:${req.ip ?? "unknown"}`;
  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 60);
    }
    if (count > env.BOT_MAX_REQUESTS_PER_MINUTE) {
      return res.status(429).json({ error: "Bot-abuse threshold exceeded" });
    }
  } catch {
    // Do not fail open requests if Redis is degraded.
  }

  return next();
}
