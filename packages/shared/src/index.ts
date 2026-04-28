import { z } from "zod";

export const chatRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const tokenChunkSchema = z.object({
  type: z.literal("token"),
  token: z.string(),
});

export const doneChunkSchema = z.object({
  type: z.literal("done"),
  conversationId: z.string().uuid(),
  messageId: z.string().uuid(),
});

export type StreamChunk =
  | z.infer<typeof tokenChunkSchema>
  | z.infer<typeof doneChunkSchema>;
