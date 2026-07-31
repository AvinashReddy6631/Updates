const OpenAI = require("openai");

const DEFAULT_TIMEOUT_MS = 20000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 120000;
const configuredTimeout = Number(process.env.OPENROUTER_TIMEOUT_MS);
const clientTimeout =
  Number.isFinite(configuredTimeout) &&
  configuredTimeout >= MIN_TIMEOUT_MS &&
  configuredTimeout <= MAX_TIMEOUT_MS
    ? configuredTimeout
    : DEFAULT_TIMEOUT_MS;

const configurationError = (message, code) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

const getOpenRouterConfig = () => {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  const primaryModel =
    process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  const fallbackModel =
    process.env.OPENROUTER_FALLBACK_MODEL?.trim() ||
    "meta-llama/llama-3.2-3b-instruct:free";
  const timeoutMs = Number(
    process.env.OPENROUTER_TIMEOUT_MS || DEFAULT_TIMEOUT_MS
  );

  if (!apiKey) {
    throw configurationError(
      "OPENROUTER_API_KEY is not configured.",
      "OPENROUTER_API_KEY_MISSING"
    );
  }

  if (!primaryModel || !fallbackModel) {
    throw configurationError(
      "OPENROUTER_MODEL and OPENROUTER_FALLBACK_MODEL must be non-empty model IDs.",
      "OPENROUTER_MODEL_MISSING"
    );
  }

  if (
    !Number.isFinite(timeoutMs) ||
    timeoutMs < MIN_TIMEOUT_MS ||
    timeoutMs > MAX_TIMEOUT_MS
  ) {
    throw configurationError(
      `OPENROUTER_TIMEOUT_MS must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS}.`,
      "OPENROUTER_TIMEOUT_INVALID"
    );
  }

  return { apiKey, primaryModel, fallbackModel, timeoutMs };
};

const client = new OpenAI({
  baseURL: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY || "missing-openrouter-api-key",
  timeout: clientTimeout,
  defaultHeaders: {
    "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:5173",
    "X-OpenRouter-Title": process.env.OPENROUTER_APP_NAME || "CareerPilot AI",
  },
});

// Keep the OpenAI-compatible client export unchanged for other existing modules.
client.getOpenRouterConfig = getOpenRouterConfig;

module.exports = client;
