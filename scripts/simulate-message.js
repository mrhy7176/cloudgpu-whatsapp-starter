/**
 * Local dev helper — simulates an incoming WhatsApp message hitting the
 * webhook without needing Meta wired up. Useful for tweaking faq.yml /
 * business.yml and seeing how the bot will reply.
 *
 *   node scripts/simulate-message.js "do you have free shipping?"
 *   node scripts/simulate-message.js "are you open right now?"
 *   node scripts/simulate-message.js "what colors do the wide-leg pants come in?"
 *
 * Requires: server already running (`npm run dev`) and OPENAI_API_KEY set so
 * the AI fallback path can succeed.
 */

const port = process.env.PORT || "3000";
const userText = process.argv.slice(2).join(" ") || "hello";
const fakeFrom = process.env.SIMULATE_FROM || "1234567890";

const payload = {
  entry: [
    {
      changes: [
        {
          value: {
            messages: [
              {
                from: fakeFrom,
                id: `wamid.${Date.now()}`,
                timestamp: String(Math.floor(Date.now() / 1000)),
                type: "text",
                text: { body: userText },
              },
            ],
          },
        },
      ],
    },
  ],
};

console.log(`[simulate] from=${fakeFrom}  text=${JSON.stringify(userText)}`);
const res = await fetch(`http://localhost:${port}/webhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
console.log(`[simulate] webhook ACK: HTTP ${res.status}`);
console.log(
  "[simulate] check the server logs for the reply that would have been sent to WhatsApp."
);
