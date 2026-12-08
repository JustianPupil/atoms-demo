import { createOpenAI } from "@ai-sdk/openai";

// Server-side only. The LLM is reached through the frp tunnel, which on the
// server is bound to loopback (127.0.0.1:31001) and never exposed publicly.
// All calls carry the API key; the client bundle never sees any of this.
const baseURL = process.env.LLM_BASE_URL ?? "http://127.0.0.1:31001/v1";
const apiKey = process.env.LLM_API_KEY ?? "";

export const llm = createOpenAI({
  baseURL,
  apiKey,
});

export const MODEL_ID = process.env.LLM_MODEL ?? "qwen4";