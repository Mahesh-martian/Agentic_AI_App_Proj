import OpenAI from "openai";
import { getSecret } from "./secrets.js";

let client: OpenAI | null = null;

export async function getOpenAIClient() {
  if (client) {
    return client;
  }

  const apiKey = await getSecret("OPENAI_API_KEY");
  client = new OpenAI({ apiKey });
  return client;
}
