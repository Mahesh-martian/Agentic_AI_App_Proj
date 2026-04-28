import { Router } from "express";
import { z } from "zod";
import { runDealQualityPipeline } from "./pipeline.js";
import { simulatedListings } from "./simulatedData.js";

const runPipelineSchema = z.object({
  provider: z.enum(["heuristic", "openai"]).default("heuristic"),
  limit: z.number().int().min(1).max(100).optional(),
  model: z.string().min(1).optional(),
});

export const dealQualityRouter = Router();

dealQualityRouter.get("/poc/simulated", (_req, res) => {
  res.json({
    source: "simulated_dutchie_style_feed",
    count: simulatedListings.length,
    listings: simulatedListings,
  });
});

dealQualityRouter.post("/poc/run", async (req, res) => {
  const parsed = runPipelineSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const run = await runDealQualityPipeline(parsed.data);
    return res.json(run);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to execute deal quality pipeline";
    return res.status(400).json({ error: message });
  }
});

