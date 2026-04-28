import { Router } from "express";
import { z } from "zod";
import { authMiddleware, type AuthenticatedRequest } from "../../core/auth.js";
import { chatRateLimiter } from "../../core/security.js";
import { env } from "../../core/env.js";
import { llmLatencyHistogram, llmTokenCounter } from "../../core/metrics.js";
import { prisma } from "../../core/db.js";
import { enforcePromptSafety } from "../safety/guard.js";
import { withRetryAndCircuitBreaker } from "../../core/resilience.js";
import { getOpenAIClient } from "../../core/openai.js";

const chatRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
});

export const chatRouter = Router();

chatRouter.post("/stream", authMiddleware, chatRateLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const userId = req.user!.id;
    const { prompt } = parsed.data;
    await enforcePromptSafety(prompt);

    const timer = llmLatencyHistogram.startTimer();

    const conversation = parsed.data.conversationId
      ? await prisma.conversation.findFirst({
          where: {
            id: parsed.data.conversationId,
            userId,
          },
        })
      : await prisma.conversation.create({
          data: {
            userId,
            title: prompt.slice(0, 60),
          },
        });

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: "USER",
        content: prompt,
      },
    });

    const messages = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "asc" },
      take: 20,
    });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const client = await getOpenAIClient();
    const stream = await withRetryAndCircuitBreaker(async () =>
      client.chat.completions.create({
        model: env.OPENAI_MODEL,
        stream: true,
        messages: messages.map((m: { role: "USER" | "ASSISTANT"; content: string }) => ({
          role: m.role === "USER" ? "user" : "assistant",
          content: m.content,
        })),
      }),
    );

    let assistantText = "";

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content ?? "";
      if (!token) {
        continue;
      }

      assistantText += token;
      llmTokenCounter.inc();
      res.write(`data: ${JSON.stringify({ type: "token", token })}\n\n`);
    }

    const assistantMessage = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: "ASSISTANT",
        content: assistantText,
      },
    });

    res.write(
      `data: ${JSON.stringify({ type: "done", conversationId: conversation.id, messageId: assistantMessage.id })}\n\n`,
    );
    res.end();
    timer();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected chat failure";
    if (!res.headersSent) {
      return res.status(400).json({ error: message });
    }
    res.write(`data: ${JSON.stringify({ type: "error", error: message })}\n\n`);
    res.end();
  }
});

chatRouter.get("/conversations", authMiddleware, async (req: AuthenticatedRequest, res) => {
  const conversations = await prisma.conversation.findMany({
    where: { userId: req.user!.id },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  res.json(conversations);
});
