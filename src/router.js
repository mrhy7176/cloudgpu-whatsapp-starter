/**
 * The brain. Given an incoming WhatsApp message, decide what to send back.
 *
 * Order of operations:
 *   1. Non-text (image / sticker / audio) → polite "I can only handle text" reply.
 *   2. Keyword-match against faq.yml — if a confident FAQ hit, return that verbatim.
 *      Costs $0 (no AI call). Most messages from existing customers land here.
 *   3. AI fallback. The AI prompt includes the business profile + the entire FAQ
 *      as context so its tone matches and it can answer ad-hoc questions like
 *      "do you ship to Singapore" without us having to enumerate every variant.
 *   4. Off-hours messages get the off_hours_template prepended; the bot still
 *      answers their question but signals "human will follow up in the morning."
 */

import cfg from "./config.js";
import { matchFaq, faqToContext } from "./faq.js";
import { isOpenNow } from "./hours.js";
import { chatCompletion } from "./ai.js";

const NON_TEXT_REPLY =
  "I can only read text messages right now. Could you describe your question in a message? " +
  "If you'd like to talk to someone, mention that and we'll route to a team member.";

function buildSystemPrompt(business, faq) {
  const products = (business.products || [])
    .map((p) => `- ${p.name} (${p.price || "ask"}): ${p.summary || ""} ${p.url ? `→ ${p.url}` : ""}`)
    .join("\n");

  return [
    `You are the customer-support assistant for "${business.name || "this business"}".`,
    business.description ? `About the business: ${business.description}` : "",
    business.brand_voice ? `Brand voice: ${business.brand_voice}` : "",
    "",
    "FAQ knowledge (use this answer if the question matches; otherwise stay consistent with it):",
    faqToContext(faq),
    "",
    products ? `Current products / catalog:\n${products}` : "",
    "",
    "Reply guidelines:",
    "- Keep replies under 4 short paragraphs. WhatsApp users skim.",
    "- Mirror the language of the user's message (English, Indonesian, Spanish, etc.).",
    "- If you do not know the answer, say so and offer to route to a human team member.",
    "- Never invent product details, prices, or shipping promises that are not in the FAQ or products list.",
    "- Do not say 'as an AI' or refer to yourself as a bot. Speak as a team member of the business.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function route(incoming) {
  // 1. Non-text guard
  if (incoming.type !== "text" || !incoming.text) {
    return { reply: NON_TEXT_REPLY, source: "non_text_guard", usage: null };
  }

  const userText = incoming.text;

  // 2. Cheap FAQ keyword match
  const faqHit = matchFaq(userText, cfg.faq);
  if (faqHit) {
    return { reply: faqHit.answer, source: "faq_keyword", usage: null };
  }

  // 3. AI fallback with full business + FAQ context
  const systemPrompt = buildSystemPrompt(cfg.business, cfg.faq);
  const ai = await chatCompletion(systemPrompt, userText);

  // 4. Maybe wrap with off-hours preface
  const openInfo = isOpenNow(cfg.business);
  let reply = ai.text;
  if (!openInfo.open && cfg.business.off_hours_template) {
    reply = `${cfg.business.off_hours_template.trim()}\n\n${reply}`;
  }
  return {
    reply,
    source: "ai_fallback",
    usage: { inputTokens: ai.inputTokens, outputTokens: ai.outputTokens },
    openInfo,
  };
}
