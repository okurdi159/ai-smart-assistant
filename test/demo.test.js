import { test } from "node:test";
import assert from "node:assert/strict";
import { isDemoMode, demoExamples, demoReply } from "../demo.js";

test("demo mode requires explicit opt-in", () => {
  assert.equal(isDemoMode("?demo=1"), true);
  for (const query of ["", "?demo=0", "?demo=yes", "?other=demo"]) assert.equal(isDemoMode(query), false);
});
test("all prepared examples produce localized deterministic responses", () => {
  for (const locale of ["en", "ckb"]) {
    assert.equal(demoExamples(locale).length, 3);
    for (const example of demoExamples(locale)) {
      assert.ok(demoReply(example, locale).length > 40);
      assert.equal(demoReply(example, locale), demoReply(" " + example + " ", locale));
    }
  }
});
test("unknown messages are never represented as AI answers", () => {
  assert.match(demoReply("unique sensitive text", "en"), /prepared examples/);
  assert.doesNotMatch(demoReply("unique sensitive text", "en"), /unique sensitive text/);
  assert.match(demoReply("نەزانراو", "ckb"), /AI نییە/);
});
