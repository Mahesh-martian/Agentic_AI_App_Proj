import { Router } from "express";
import { z } from "zod";
import { authMiddleware, type AuthenticatedRequest } from "../../core/auth.js";
import { toolCallQueue } from "../../core/queue.js";

const createJobSchema = z.object({
  prompt: z.string().min(1).max(4000),
});

export const jobsRouter = Router();

jobsRouter.post("/tool-call", authMiddleware, async (req: AuthenticatedRequest, res) => {
  const parsed = createJobSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const job = await toolCallQueue.add("tool-call", {
    userId: req.user!.id,
    prompt: parsed.data.prompt,
  });

  return res.status(202).json({ jobId: job.id });
});

jobsRouter.get("/:jobId", authMiddleware, async (req, res) => {
  const job = await toolCallQueue.getJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: "Job not found" });
  }

  const state = await job.getState();
  return res.status(200).json({
    id: job.id,
    state,
    result: job.returnvalue ?? null,
    failedReason: job.failedReason ?? null,
  });
});
