/**
 * Minimal Meta WhatsApp Cloud API client. We only need outbound text + the
 * webhook verification handshake, so no library — fetch is fine.
 *
 * Cloud API docs: https://developers.facebook.com/docs/whatsapp/cloud-api/
 */

import cfg from "./config.js";

const API_BASE = "https://graph.facebook.com";

/**
 * Send a text reply back to the user. WhatsApp Cloud API limits each message
 * body to 4096 chars; we truncate defensively.
 */
export async function sendText(toPhoneE164, body) {
  if (!body) return;
  const safeBody = String(body).slice(0, 4000);
  const url = `${API_BASE}/${cfg.whatsapp.apiVersion}/${cfg.whatsapp.phoneNumberId}/messages`;
  const payload = {
    messaging_product: "whatsapp",
    to: toPhoneE164,
    type: "text",
    text: { body: safeBody, preview_url: true },
  };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.whatsapp.token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`WhatsApp send failed: HTTP ${res.status} — ${t.slice(0, 300)}`);
  }
  return res.json();
}

/**
 * Verify the GET /webhook handshake Meta sends when you first attach a webhook
 * URL in the Meta dashboard. Echoes back hub.challenge if our verify token
 * matches what's configured.
 */
export function verifyWebhook(query) {
  const mode = query["hub.mode"];
  const token = query["hub.verify_token"];
  const challenge = query["hub.challenge"];
  if (mode === "subscribe" && token === cfg.whatsapp.verifyToken) {
    return { ok: true, challenge };
  }
  return { ok: false };
}

/**
 * Parse the incoming POST /webhook body. Returns an array of normalized
 * { from, text, messageId, timestamp } objects for every user-sent text msg
 * in the payload (Meta batches multiple per delivery). Other message types
 * (image, audio, sticker) return null text so the router can decide whether
 * to ignore or respond with a "we only handle text" template.
 */
export function parseIncoming(body) {
  const out = [];
  const entries = body?.entry || [];
  for (const entry of entries) {
    const changes = entry.changes || [];
    for (const change of changes) {
      const value = change.value || {};
      const messages = value.messages || [];
      for (const m of messages) {
        const from = m.from;
        const messageId = m.id;
        const timestamp = m.timestamp ? new Date(parseInt(m.timestamp, 10) * 1000) : new Date();
        if (m.type === "text") {
          out.push({ from, text: m.text?.body || "", messageId, timestamp, type: "text" });
        } else {
          out.push({ from, text: null, messageId, timestamp, type: m.type || "unknown" });
        }
      }
    }
  }
  return out;
}
