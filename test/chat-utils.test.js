import { test } from "node:test";
import assert from "node:assert/strict";
import { appendExchange, buildChatRequest, formatTranscript, MAX_REQUEST_BYTES } from "../chat-utils.js";
import { translations, directionFor, errorKeyForStatus } from "../i18n.js";

test("context retains only five complete exchanges", () => {
  const history = [];
  for (let i = 0; i < 10; i++) appendExchange(history, String(i), "reply");
  assert.equal(history.length, 10);
  assert.equal(history[0].content, "5");
  assert.deepEqual(buildChatRequest("new", history).history, history);
});
test("clips long model replies without creating a dangling surrogate", () => {
  const history = [{ role: "user", content: "hi" }, { role: "assistant", content: "a".repeat(3999) + "😀" }];
  const request = buildChatRequest("new", history);
  assert.equal(request.history[1].content.length, 3999);
});
test("multibyte and escaped text stay within serialized request size", () => {
  const history = [];
  for (let i = 0; i < 5; i++) appendExchange(history, "😀".repeat(2000), "\u0000".repeat(4000));
  const body = buildChatRequest("کوردی", history);
  assert.ok(new TextEncoder().encode(JSON.stringify(body)).length <= MAX_REQUEST_BYTES);
  assert.ok(body.history.length < 10);
  assert.equal(body.history.length % 2, 0);
  assert.equal(body.history.at(-1).role, "assistant");
});
test("translations cover identical keys and locale sets correct direction", () => {
  assert.deepEqual(Object.keys(translations.ckb).sort(), Object.keys(translations.en).sort());
  assert.equal(directionFor("ckb"), "rtl");
  assert.equal(directionFor("en"), "ltr");
  assert.equal(errorKeyForStatus(429), "rate");
  assert.equal(errorKeyForStatus(504), "timeout");
});
test("transcript preserves multilingual text and role labels", () => {
  assert.equal(formatTranscript([{ role: "user", content: "سڵاو" }, { role: "assistant", content: "Hello" }], translations.en),
    "You:\nسڵاو\n\nAssistant:\nHello");
});
