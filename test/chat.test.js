import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/chat.js";

const originalApiKey = process.env.GEMINI_API_KEY;
const originalFetch = globalThis.fetch;
let nextClientId = 0;

function createResponse() {
  return {
    statusCode: null,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function request({ method = "POST", body, headers = {}, ip } = {}) {
  const res = createResponse();
  const id = ip || `198.51.100.${++nextClientId}`;
  await handler(
    {
      method,
      body,
      headers: {
        host: "assistant.example",
        origin: "https://assistant.example",
        "content-type": "application/json",
        "x-forwarded-for": id,
        ...headers,
      },
    },
    res,
  );
  return res;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }
});

test("validates the request and sends bounded conversation context to Gemini", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    assert.match(url, /generativelanguage\.googleapis\.com/);
    requestOptions = options;
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Hello back." }] } }],
      }),
    };
  };

  const res = await request({
    body: {
      message: "Say hello",
      history: [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello" },
      ],
    },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { reply: "Hello back." });
  assert.equal(res.headers["cache-control"], "no-store");
  assert.equal(requestOptions.headers["x-goog-api-key"], "test-key");
  assert.equal(requestOptions.signal instanceof AbortSignal, true);
  const sent = JSON.parse(requestOptions.body);
  assert.equal(sent.contents[0].role, "user");
  assert.equal(sent.contents[1].role, "model");
  assert.equal(sent.contents[2].parts[0].text, "Say hello");
  assert.equal(sent.generationConfig.maxOutputTokens, 1024);
});

test("rejects unsupported methods and cross-origin requests", async () => {
  const methodRes = await request({ method: "GET" });
  assert.equal(methodRes.statusCode, 405);
  assert.equal(methodRes.headers.allow, "POST");

  const originRes = await request({
    body: { message: "hello" },
    headers: { origin: "https://attacker.example" },
  });
  assert.equal(originRes.statusCode, 403);
});

test("rejects invalid and oversized user input without calling Gemini", async () => {
  globalThis.fetch = async () => {
    assert.fail("Gemini must not be called for invalid input");
  };

  const empty = await request({ body: { message: "  " } });
  assert.equal(empty.statusCode, 400);

  const tooLong = await request({ body: { message: "x".repeat(4001) } });
  assert.equal(tooLong.statusCode, 413);

  const invalidHistory = await request({
    body: { message: "hello", history: [{ role: "assistant", content: "out of turn" }] },
  });
  assert.equal(invalidHistory.statusCode, 400);
});

test("requires JSON requests and rejects invalid history types", async () => {
  const unsupportedType = await request({
    body: { message: "hello" },
    headers: { "content-type": "application/jsonp" },
  });
  assert.equal(unsupportedType.statusCode, 415);

  const invalidHistory = await request({
    body: { message: "hello", history: null },
  });
  assert.equal(invalidHistory.statusCode, 400);
});

test("returns a safe configuration error when the provider key is missing", async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await request({ body: { message: "hello" } });
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: "The assistant is not configured yet." });
});

test("does not expose provider errors to the client", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => ({
    ok: false,
    status: 429,
    json: async () => ({ error: { message: "sensitive provider detail" } }),
  });

  const res = await request({ body: { message: "hello" } });
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, { error: "The AI provider could not complete the request." });
  assert.equal(JSON.stringify(res.body).includes("sensitive"), false);
});

test("aborts provider requests that exceed the timeout", async (t) => {
  process.env.GEMINI_API_KEY = "test-key";
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.fetch = async (_url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(new Error("aborted")),
        { once: true },
      );
    });

  const pendingRequest = request({ body: { message: "hello" } });
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(15_000);
  const res = await pendingRequest;

  assert.equal(res.statusCode, 504);
  assert.deepEqual(res.body, {
    error: "The assistant took too long to respond. Please try again.",
  });
});

test("limits requests from one client and supplies a retry interval", async () => {
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = async () => {
    assert.fail("Gemini must not be called when the key is missing");
  };
  const ip = `198.51.100.${++nextClientId}`;
  const results = [];
  for (let index = 0; index < 11; index += 1) {
    results.push(await request({ body: { message: "hello" }, ip }));
  }

  assert.equal(results[9].statusCode, 503);
  assert.equal(results[10].statusCode, 429);
  assert.ok(Number(results[10].headers["retry-after"]) > 0);
});

test("combines visible Gemini text parts and excludes thought parts", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [
      { text: "private reasoning", thought: true },
      { text: "سڵاو" }, { text: "!" }, { inlineData: {} },
    ] } }] }),
  });
  const res = await request({ body: { message: "hello" } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { reply: "سڵاو!" });
});
