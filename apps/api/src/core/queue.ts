import { Job, Queue, Worker } from "bullmq";
import { env } from "./env.js";

const connection = {
  host: new URL(env.REDIS_URL).hostname,
  port: Number(new URL(env.REDIS_URL).port || 6379),
};

export const toolCallQueue = new Queue("tool-call", { connection });

export type ToolCallPayload = {
  userId: string;
  prompt: string;
};

export function createToolCallWorker(
  processor: (job: Job<ToolCallPayload>) => Promise<{ output: string }>,
) {
  return new Worker<ToolCallPayload>("tool-call", processor, { connection });
}
