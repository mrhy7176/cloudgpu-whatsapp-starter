/**
 * Single source of truth for all configuration. Throws clearly if a required
 * env var is missing rather than silently 500-ing on the first message.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

function requireEnv(name) {
  const v = process.env[name];
  if (!v || v.startsWith("EAAxxxxxxx") || v.startsWith("cgw-sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")) {
    throw new Error(
      `Missing required env var ${name}. Set it in your hosting provider's env panel ` +
        `or in a local .env file. See .env.example for the full list.`
    );
  }
  return v;
}

function loadYaml(relPath) {
  const file = path.join(ROOT, relPath);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Config file ${relPath} not found at ${file}. The bot needs both faq.yml and ` +
        `business.yml in the repo root. Copy from the templates if you deleted yours.`
    );
  }
  return YAML.parse(fs.readFileSync(file, "utf8"));
}

const cfg = {
  whatsapp: {
    token: requireEnv("WHATSAPP_TOKEN"),
    phoneNumberId: requireEnv("WHATSAPP_PHONE_NUMBER_ID"),
    verifyToken: requireEnv("WHATSAPP_VERIFY_TOKEN"),
    apiVersion: process.env.WHATSAPP_API_VERSION || "v20.0",
  },
  ai: {
    apiKey: requireEnv("OPENAI_API_KEY"),
    baseUrl: process.env.OPENAI_BASE_URL || "https://cloudgpu.app/v1",
    model: process.env.AI_MODEL || "deepseek-v4-flash",
    maxTokens: parseInt(process.env.AI_MAX_TOKENS || "400", 10),
  },
  server: {
    port: parseInt(process.env.PORT || "3000", 10),
    host: process.env.HOST || "0.0.0.0",
  },
  business: loadYaml("business.yml"),
  faq: loadYaml("faq.yml").faq || [],
};

export default cfg;
