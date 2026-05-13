/**
 * Entry point. Two routes:
 *   GET  /webhook  — Meta's webhook-verification handshake.
 *   POST /webhook  — incoming user messages from Meta.
 * Plus a health probe at GET / for hosting providers' uptime checks.
 *
 * We acknowledge Meta's POST within 200ms regardless of how long the AI call
 * takes, then process the message asynchronously and call WhatsApp's send-API
 * to deliver the reply. This stops Meta from retrying the webhook and creating
 * duplicate replies.
 */

import Fastify from "fastify";
import cfg from "./config.js";
import { verifyWebhook, parseIncoming, sendText } from "./whatsapp.js";
import { route } from "./router.js";

const app = Fastify({ logger: { level: "info" } });

app.get("/", async () => ({
  ok: true,
  service: "cloudgpu-whatsapp-starter",
  ai_provider: cfg.ai.baseUrl,
  ai_model: cfg.ai.model,
  business: cfg.business?.name || null,
  faq_entries: cfg.faq?.length || 0,
}));

app.get("/webhook", async (req, reply) => {
  const result = verifyWebhook(req.query || {});
  if (result.ok) {
    reply.code(200).type("text/plain").send(result.challenge);
  } else {
    reply.code(403).send("verify_token mismatch");
  }
});

app.post("/webhook", async (req, reply) => {
  // ACK first, process after — Meta retries aggressively if we hang.
  reply.code(200).send({ ok: true });

  const messages = parseIncoming(req.body || {});
  for (const m of messages) {
    handleMessage(m).catch((err) => {
      app.log.error({ err: err.message, from: m.from }, "handler failed");
    });
  }
});

async function handleMessage(incoming) {
  const t0 = Date.now();
  // Step 1: routing decision — log this regardless of whether sending succeeds
  // so we can debug FAQ-vs-AI behavior without needing a working WhatsApp setup.
  let routed;
  try {
    routed = await route(incoming);
    app.log.info(
      {
        from: incoming.from,
        source: routed.source,
        latency_ms: Date.now() - t0,
        in_tokens: routed.usage?.inputTokens,
        out_tokens: routed.usage?.outputTokens,
        reply_preview: routed.reply ? routed.reply.slice(0, 120) : null,
      },
      "routed"
    );
  } catch (err) {
    app.log.error(
      { err: err.message, from: incoming.from, stage: "route" },
      "route failed"
    );
    return; // can't recover meaningfully
  }
  // Step 2: outbound send
  if (!routed.reply) return;
  try {
    await sendText(incoming.from, routed.reply);
    app.log.info({ from: incoming.from }, "sent");
  } catch (err) {
    app.log.error(
      { err: err.message, from: incoming.from, stage: "whatsapp_send" },
      "send failed"
    );
  }
}

const start = async () => {
  try {
    await app.listen({ port: cfg.server.port, host: cfg.server.host });
    app.log.info(
      `cloudgpu-whatsapp-starter ready — ${cfg.business?.name || "(no business name)"}, ` +
        `AI=${cfg.ai.model} via ${cfg.ai.baseUrl}, FAQ rows=${cfg.faq.length}`
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
