import test from "node:test";
import assert from "node:assert/strict";
import { cost, report, run, validate } from "../core.js";
import config from "../example.json" with { type: "json" };
test("charges cached tokens once", () =>
  assert.equal(
    cost(
      { input: 2, cached: 0.2, output: 5 },
      {
        prompt_tokens: 1000,
        prompt_tokens_details: { cached_tokens: 500 },
        completion_tokens: 100,
      },
    ),
    0.0016,
  ));
test("missing usage is unknown", () => assert.equal(cost({}, null), null));
test("blocks remote plaintext and unrelated environment variables", () => {
  assert.throws(() =>
    validate([config[0], { ...config[1], url: "http://example.org" }], {}),
  );
  assert.throws(() =>
    validate([config[0], { ...config[1], keyEnv: "HOME" }], { HOME: "x" }),
  );
});
test("isolates errors and escapes HTML", async () => {
  const r = await run(config, "test", {}, async (url, opts) =>
    JSON.parse(opts.body).model === "llama3.2"
      ? Response.json({
          choices: [{ message: { content: "<script>alert(1)</script>" } }],
        })
      : new Response("", { status: 429 }),
  );
  assert.equal(r[1].error, "HTTP 429");
  assert.ok(!report(r).includes("<script>"));
});
