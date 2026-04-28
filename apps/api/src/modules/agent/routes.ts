import { Router } from "express";
import { z } from "zod";
import { authMiddleware, type AuthenticatedRequest } from "../../core/auth.js";
import { AgentRuntime } from "../../core/agent/runtime.js";
import { RedisApprovalStore, RedisMemoryStore } from "../../core/agent/stores.js";
import { redis } from "../../core/redis.js";

const runSchema = z.object({
  goal: z.string().min(1).max(4000),
});

const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
});

const runtime = AgentRuntime.withDefaults(new RedisApprovalStore(redis), new RedisMemoryStore(redis));

export const agentRouter = Router();

agentRouter.get("/tools", authMiddleware, async (req: AuthenticatedRequest, res) => {
  res.status(200).json({
    tools: await runtime.listTools({
      userId: req.user!.id,
      tenantId: req.user!.tenantId,
      role: req.user!.role,
      scopes: req.user!.scopes,
    }),
  });
});

agentRouter.post("/run", authMiddleware, async (req: AuthenticatedRequest, res) => {
  if (!req.user!.scopes.includes("agent:run")) {
    return res.status(403).json({ error: "Missing agent:run scope" });
  }

  const parsed = runSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const result = await runtime.run(parsed.data.goal, {
    userId: req.user!.id,
    tenantId: req.user!.tenantId,
    role: req.user!.role,
    scopes: req.user!.scopes,
  });
  return res.status(200).json(result);
});

agentRouter.post("/approval/:approvalId", authMiddleware, async (req: AuthenticatedRequest, res) => {
  const parsed = decisionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const updated = await runtime.setApprovalDecision(req.params.approvalId, parsed.data.decision, req.user!.id);
  if (!updated) {
    return res.status(404).json({ error: "Approval not found" });
  }

  return res.status(200).json(updated);
});

agentRouter.get("/approval/:approvalId", authMiddleware, async (req: AuthenticatedRequest, res) => {
  const approval = await runtime.getApproval(req.params.approvalId);
  if (!approval || approval.userId !== req.user!.id) {
    return res.status(404).json({ error: "Approval not found" });
  }

  return res.status(200).json(approval);
});

agentRouter.post("/resume/:approvalId", authMiddleware, async (req: AuthenticatedRequest, res) => {
  const result = await runtime.resumeApproval(req.params.approvalId, {
    userId: req.user!.id,
    tenantId: req.user!.tenantId,
    role: req.user!.role,
    scopes: req.user!.scopes,
  });
  return res.status(200).json(result);
});
