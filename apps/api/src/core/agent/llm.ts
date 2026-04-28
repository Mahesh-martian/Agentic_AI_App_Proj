import { z } from "zod";
import { env } from "../env.js";
import { getOpenAIClient } from "../openai.js";

const planSchema = z.object({
  steps: z.array(
    z.object({
      objective: z.string().min(1),
      toolName: z.string().min(1),
      input: z.string().min(1),
    }),
  ),
});

export async function planWithLlm(goal: string, memoryHint: string, allowedTools: string[]) {
  const client = await getOpenAIClient();
  const response = await client.chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Return strict JSON with shape {\"steps\":[{\"objective\":string,\"toolName\":string,\"input\":string}]}. Use only allowed tools.",
      },
      {
        role: "user",
        content: `Goal: ${goal}\nMemory: ${memoryHint}\nAllowed tools: ${allowedTools.join(", ")}`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const text = response.choices[0]?.message?.content ?? "{}";
  const parsed = planSchema.safeParse(JSON.parse(text));
  if (!parsed.success || parsed.data.steps.length === 0) {
    throw new Error("LLM planner returned invalid plan");
  }

  return parsed.data.steps;
}

export async function critiqueWithLlm(goal: string, output: string) {
  const client = await getOpenAIClient();
  const response = await client.chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: [
      {
        role: "system",
        content: "Return one concise quality critique sentence.",
      },
      {
        role: "user",
        content: `Goal: ${goal}\nOutput: ${output}`,
      },
    ],
    stream: false,
  });

  return response.choices[0]?.message?.content ?? "Critic: no critique generated";
}

export async function executeKnowledgeWithLlm(input: string) {
  const client = await getOpenAIClient();
  const response = await client.chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: [
      {
        role: "system",
        content: "Provide concise operationally useful answer.",
      },
      {
        role: "user",
        content: input,
      },
    ],
    stream: false,
  });

  return response.choices[0]?.message?.content ?? "";
}
