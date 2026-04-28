import { createToolCallWorker } from "../core/queue.js";
import { getOpenAIClient } from "../core/openai.js";
import { env } from "../core/env.js";
import { logger } from "../core/logger.js";

if (!env.QUEUE_ENABLED) {
  logger.warn("Queue disabled; worker is exiting");
  process.exit(0);
}

const worker = createToolCallWorker(async (job) => {
  const client = await getOpenAIClient();
  const response = await client.chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: [
      { role: "system", content: "You are a reliable async tool-call assistant." },
      { role: "user", content: job.data.prompt },
    ],
    stream: false,
  });

  return { output: response.choices[0]?.message?.content ?? "" };
});

worker.on("completed", (job) => {
  logger.info({ jobId: job.id }, "Tool-call job completed");
});

worker.on("failed", (job, error) => {
  logger.error({ jobId: job?.id, err: error }, "Tool-call job failed");
});
