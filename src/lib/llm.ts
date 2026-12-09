import { createOpenAI } from "@ai-sdk/openai";

// Server-side only. LLM endpoint and key come from .env (see DEPLOY.md);
// all calls carry the API key and the client bundle never sees any of this.
const baseURL = process.env.LLM_BASE_URL ?? "http://127.0.0.1:8099/v1";
const apiKey = process.env.LLM_API_KEY ?? "";

export const llm = createOpenAI({
  baseURL,
  apiKey,
});

export const MODEL_ID = process.env.LLM_MODEL ?? "gpt-4o-mini";