const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 10;
const MAX_TOTAL_INPUT_BYTES = 64 * 1024;
const MAX_CONTENT_LENGTH = 64 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_REQUESTS = 10;
const MAX_RATE_LIMIT_CLIENTS = 5000;
const rateLimitBuckets = new Map();

function respond(res, status, body, headers = {}) {
  res.setHeader("Cache-Control", "no-store");
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
  return res.status(status).json(body);
}

function getClientKey(req) {
  const forwardedFor = req.headers?.["x-forwarded-for"];
  const forwardedAddress =
    typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "";
  return forwardedAddress || req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(clientKey, now = Date.now()) {
  let bucket = rateLimitBuckets.get(clientKey);
  if (!bucket || now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) {
    if (!bucket && rateLimitBuckets.size >= MAX_RATE_LIMIT_CLIENTS) {
      for (const [key, value] of rateLimitBuckets) {
        if (now - value.startedAt >= RATE_LIMIT_WINDOW_MS) {
          rateLimitBuckets.delete(key);
        }
      }

      if (rateLimitBuckets.size >= MAX_RATE_LIMIT_CLIENTS) {
        return { allowed: false, retryAfter: 60 };
      }
    }

    bucket = { startedAt: now, count: 0 };
    rateLimitBuckets.set(clientKey, bucket);
  }

  if (bucket.count >= RATE_LIMIT_REQUESTS) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((bucket.startedAt + RATE_LIMIT_WINDOW_MS - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true };
}

function validateInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object.", status: 400 };
  }

  if (Object.keys(body).some((key) => key !== "message" && key !== "history")) {
    return { error: "Request contains unsupported fields.", status: 400 };
  }

  if (typeof body.message !== "string") {
    return { error: "Message must be a string.", status: 400 };
  }

  const message = body.message.trim();
  if (!message) {
    return { error: "Message cannot be empty.", status: 400 };
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { error: "Message is too long. Maximum length is 4000 characters.", status: 413 };
  }

  const history = body.history === undefined ? [] : body.history;
  if (!Array.isArray(history) || history.length > MAX_HISTORY_MESSAGES || history.length % 2 !== 0) {
    return { error: "Conversation history is invalid or too long.", status: 400 };
  }

  let totalBytes = Buffer.byteLength(message, "utf8");
  const contents = [];

  for (let index = 0; index < history.length; index += 1) {
    const item = history[index];
    const expectedRole = index % 2 === 0 ? "user" : "assistant";

    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      item.role !== expectedRole ||
      typeof item.content !== "string" ||
      !item.content.trim() ||
      item.content.length > MAX_MESSAGE_LENGTH ||
      Object.keys(item).some((key) => key !== "role" && key !== "content")
    ) {
      return { error: "Conversation history is invalid.", status: 400 };
    }

    totalBytes += Buffer.byteLength(item.content, "utf8");
    contents.push({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content }] });
  }

  if (totalBytes > MAX_TOTAL_INPUT_BYTES) {
    return { error: "Conversation is too long. Clear the chat and try again.", status: 413 };
  }

  contents.push({ role: "user", parts: [{ text: message }] });
  return { contents };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return respond(res, 405, { error: "Method not allowed." }, { Allow: "POST" });
  }

  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (origin && host) {
    try {
      if (new URL(origin).host.toLowerCase() !== String(host).toLowerCase()) {
        return respond(res, 403, { error: "Cross-origin requests are not allowed." });
      }
    } catch {
      return respond(res, 403, { error: "Request origin is invalid." });
    }
  }

  const contentLength = Number(req.headers?.["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
    return respond(res, 413, { error: "Request body is too large." });
  }

  const contentType = req.headers?.["content-type"] || "";
  if (contentType.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return respond(res, 415, { error: "Content-Type must be application/json." });
  }

  const limit = checkRateLimit(getClientKey(req));
  if (!limit.allowed) {
    return respond(
      res,
      429,
      { error: "Too many requests. Please wait before trying again." },
      { "Retry-After": String(limit.retryAfter) },
    );
  }

  const validation = validateInput(req.body);
  if (validation.error) {
    return respond(res, validation.status, { error: validation.error });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return respond(res, 503, { error: "The assistant is not configured yet." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const upstream = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: validation.contents,
        generationConfig: {
          maxOutputTokens: 1024,
          temperature: 0.7,
        },
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return respond(res, 502, { error: "The AI provider could not complete the request." });
    }

    const data = await upstream.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts.filter((part) => part && part.thought !== true && typeof part.text === "string").map((part) => part.text).join("")
      : "";
    if (typeof reply !== "string" || !reply.trim()) {
      return respond(res, 502, { error: "The AI provider returned an empty response." });
    }

    return respond(res, 200, { reply });
  } catch {
    if (controller.signal.aborted) {
      return respond(res, 504, { error: "The assistant took too long to respond. Please try again." });
    }
    return respond(res, 502, { error: "The assistant could not reach the AI provider." });
  } finally {
    clearTimeout(timeout);
  }
}
