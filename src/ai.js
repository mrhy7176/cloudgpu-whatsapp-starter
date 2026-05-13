/**
 * OpenAI-compatible chat completion. Defaults to cloudgpu.app/v1 but works
 * against any OpenAI-shaped endpoint (openai.com, deepseek.com direct,
 * together.ai, fireworks.ai, etc.) just by changing OPENAI_BASE_URL.
 */

import cfg from "./config.js";

/**
 * Single-shot chat completion (no streaming — WhatsApp is one-message-at-a-time
 * anyway so streaming would buy us nothing).
 */
export async function chatCompletion(systemPrompt, userMessage) {
  const url = `${cfg.ai.baseUrl}/chat/completions`;
  const body = {
    model: cfg.ai.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    max_tokens: cfg.ai.maxTokens,
    temperature: 0.4,
  };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.ai.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI provider failed: HTTP ${res.status} — ${t.slice(0, 500)}`);
  }
  const json = await res.json();
  const text = json.choices?.[0]?.message?.content?.trim() || "";
  const usage = json.usage || {};
  return {
    text,
    inputTokens: usage.prompt_tokens || 0,
    outputTokens: usage.completion_tokens || 0,
  };
}
