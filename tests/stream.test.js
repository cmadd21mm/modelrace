import test from "node:test";
import assert from "node:assert/strict";
import { readStream } from "../stream.js";
import { discover, compareRuns } from "../history.js";
import { streamStats, suiteChecks } from "../benchmark.js";
import data from "../recording/trials.json" with { type: "json" };
import suite from "../suite.json" with { type: "json" };
test("fragmented SSE, role-only first chunk, final usage and truncation", async () => {
  const raw =
    'data: {"choices":[{"delta":{"role":"assistant"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"日"}}]}\n\ndata: {"choices":[],"usage":{"completion_tokens":1}}\n\ndata: [DONE]\n\n';
  const parts = new ReadableStream({
    start(c) {
      for (const byte of new TextEncoder().encode(raw))
        c.enqueue(Uint8Array.of(byte));
      c.close();
    },
  });
  const r = await readStream(new Response(parts), performance.now());
  assert.equal(r.choices[0].message.content, "日");
  assert.equal(r.usage.completion_tokens, 1);
  assert.ok(r.firstMs >= 0);
  await assert.rejects(
    readStream(new Response(raw.split("data: [DONE]")[0]), 0),
    /Truncated/,
  );
});
test("discovery only reads loopback models", async () => {
  const out = await discover(async (url) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:(11434|1234)\/v1\/models$/);
    return Response.json({ data: [{ id: "test" }] });
  });
  assert.equal(out.length, 2);
});
test("compare like runs, reject incompatible sets and report actual tokens only", () => {
  assert.equal(suiteChecks(suite).length, 30);
  assert.throws(() => suiteChecks([{ prompt: "", expected: "a" }]));
  assert.equal(compareRuns(data, data)[0].medianDeltaMs, 0);
  assert.throws(() => compareRuns(data, { ...data, tasks: suite }));
  assert.equal(
    streamStats([
      { ms: 200, tokens: 5 },
      { ms: 100, tokens: null },
    ]).medianTokensPerSecond,
    25,
  );
});

import streamed from "../recording/streamed.json" with { type: "json" };
import { summarize } from "../benchmark.js";
test("published streaming medians and exact counts are reproducible", () => {
  assert.equal(streamed.trials.length, 120);
  assert.deepEqual(streamed.tasks, suite);
  streamed.summaries.forEach(({ name, model, ...expected }, i) => {
    const rows = streamed.trials.filter((r) => r.endpoint === i);
    for (const r of rows) {
      assert.equal(r.correct, r.answer.trim() === suite[r.task].expected);
      assert.ok(r.firstMs <= r.ms);
    }
    assert.deepEqual({ ...summarize(rows), ...streamStats(rows) }, expected);
  });
});
