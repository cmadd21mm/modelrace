import test from "node:test";
import assert from "node:assert/strict";
import config from "../example.json" with { type: "json" };
import { benchmark, benchmarkHTML, summarize } from "../benchmark.js";
test("order alternates, warmups excluded, unsafe output escaped and failures counted", async () => {
  let active = 0,
    calls = 0;
  const result = await benchmark(config, 2, async (url, opts) => {
    assert.equal(active++, 0);
    calls++;
    const { temperature, max_tokens, model } = JSON.parse(opts.body);
    assert.equal(temperature, 0);
    assert.equal(max_tokens, 32);
    await new Promise((resolve) => setTimeout(resolve, 2));
    active--;
    if (calls === 5) return new Response("", { status: 429 });
    return Response.json({
      choices: [
        { message: { content: model === config[0].model ? "<script>" : "42" } },
      ],
    });
  });
  assert.equal(calls, 14);
  assert.deepEqual(
    result.trials.slice(0, 4).map((t) => t.endpoint),
    [0, 1, 1, 0],
  );
  assert.equal(result.summaries[1].failures, 1);
  assert.equal(result.summaries[1].correct, 1);
  assert.ok(!benchmarkHTML(result).includes("<script>"));
  assert.ok(!JSON.stringify(result).includes("http://"));
});
test("latency excludes failures and includes fast wrong answers", () => {
  assert.deepEqual(
    summarize([
      { ms: 3, correct: false },
      { ms: 10, correct: true },
      { error: "failed" },
    ]),
    { attempts: 3, correct: 1, failures: 1, medianMs: 6.5, p95Ms: 10 },
  );
  assert.equal(summarize([{ error: "failed" }]).medianMs, null);
});
test("reject remote hosts or unbalanced runs before sending", async () => {
  await assert.rejects(benchmark(config, 3), /even/);
  await assert.rejects(
    benchmark([{ ...config[0], url: "https://example.org" }, config[1]]),
    /loopback/,
  );
});

import measured from "../recording/trials.json" with { type: "json" };
test("recompute the published figures from raw trials", () => {
  assert.equal(measured.trials.length, 24);
  for (const [
    index,
    { name, model, ...metrics },
  ] of measured.summaries.entries()) {
    const rows = measured.trials.filter((t) => t.endpoint === index);
    for (const row of rows)
      assert.equal(
        row.correct,
        row.answer.trim() === measured.tasks[row.task].expected,
      );
    assert.deepEqual(summarize(rows), metrics);
  }
});
