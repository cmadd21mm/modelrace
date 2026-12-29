import { trial, validate, escape } from "./core.js";
import os from "node:os";
import { readFileSync } from "node:fs";
export const tasks = [
  {
    prompt: "Reply with only the decimal integer. What is 17 + 25?",
    expected: "42",
  },
  {
    prompt:
      "Return only the last word in this list, without punctuation: copper, oak, river",
    expected: "river",
  },
  {
    prompt:
      "Output exactly the two-letter country code for Japan in uppercase. No explanation.",
    expected: "JP",
  },
];
export function summarize(rows) {
  const valid = rows
    .filter((r) => !r.error)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const n = valid.length;
  return {
    attempts: rows.length,
    failures: rows.length - n,
    correct: rows.filter((r) => r.correct).length,
    medianMs: n
      ? (valid[Math.floor((n - 1) / 2)] + valid[Math.floor(n / 2)]) / 2
      : null,
    p95Ms: n ? valid[Math.ceil(n * 0.95) - 1] : null,
  };
}
export async function benchmark(config, repeats = 4, request = fetch) {
  validate(config, {});
  if (
    config.length !== 2 ||
    config.some(
      (r) =>
        r.keyEnv ||
        !["127.0.0.1", "[::1]", "localhost"].includes(new URL(r.url).hostname),
    )
  )
    throw Error("Use two local loopback endpoints without keys.");
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20 || repeats % 2)
    throw Error("Choose an even number of trials from 2 to 20.");
  const policy = {
    repeats,
    order: "Serial, alternating first endpoint within each prompt",
    warmup: "One excluded request per endpoint",
    temperature: 0,
    maxTokens: 32,
    timeoutMs: 90000,
  };
  const machine = {
    platform: os.platform(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model,
    logicalCPUs: os.cpus().length,
    memoryGiB: Math.round(os.totalmem() / 2 ** 30),
    node: process.version,
  };
  const started = new Date().toISOString();
  const warmups = [],
    trials = [];
  const warmupPrompt = "Reply only with OK.";
  for (const [endpoint, r] of config.entries())
    warmups.push({ endpoint, ...(await trial(r, warmupPrompt, {}, request)) });
  for (const [task, t] of tasks.entries()) {
    for (let round = 0; round < repeats; round++) {
      for (const endpoint of (round + task) % 2 ? [1, 0] : [0, 1]) {
        const result = await trial(config[endpoint], t.prompt, {}, request);
        trials.push({
          task,
          round,
          endpoint,
          ...result,
          correct: result.answer?.trim() === t.expected,
        });
      }
    }
  }
  const summaries = config.map(({ name, model }, i) => ({
    name,
    model,
    ...summarize(trials.filter((t) => t.endpoint === i)),
  }));
  return {
    started,
    machine,
    policy,
    warmupPrompt,
    warmups,
    tasks,
    trials,
    summaries,
  };
}
export function benchmarkHTML(result) {
  const { machine, policy, summaries, trials, tasks, warmups } = result;
  const style = readFileSync(new URL("./report.css", import.meta.url), "utf8");
  const cell = (v) => "<td>" + escape(v) + "</td>";
  const time = (n) => (n == null ? "—" : n + " ms");
  const rows = summaries
    .map(
      (s, i) =>
        '<article><span class="position">0' +
        (i + 1) +
        '</span><div class="entry"><h2>' +
        escape(s.name) +
        "</h2><small>" +
        escape(s.model) +
        '</small></div><div class="result"><strong>' +
        time(s.medianMs) +
        "</strong><small>Median · p95 " +
        time(s.p95Ms) +
        '</small></div><div class="answer"><strong>' +
        s.correct +
        " / " +
        s.attempts +
        " exact</strong><small>" +
        s.failures +
        " failed requests · warm-up " +
        escape(warmups[i].error || time(warmups[i].ms)) +
        "</small></div></article>",
    )
    .join("");
  const detail = tasks
    .map(
      (t, i) =>
        "<h2>" +
        escape(t.prompt) +
        "</h2><p>Expected <mark>" +
        escape(t.expected) +
        '</mark></p><div class="overflow"><table><thead><tr><th>Round</th><th>Endpoint</th><th>Time</th><th>Exact</th><th>Answer or error</th></tr></thead><tbody>' +
        trials
          .filter((r) => r.task === i)
          .map(
            (r) =>
              "<tr>" +
              [
                r.round + 1,
                r.name,
                time(r.ms),
                r.error ? "—" : r.correct ? "Yes" : "No",
                r.error || r.answer,
              ]
                .map(cell)
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>",
    )
    .join("");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;"><title>ModelRace · Local benchmark</title><style>' +
    style +
    "</style><main><header><h1><i></i>ModelRace</h1><span>Local benchmark · " +
    escape(result.started) +
    '</span></header><div class="summary"><b>' +
    tasks.length +
    " prompts × " +
    policy.repeats +
    " trials</b><p>Serial runs · alternating order · one warm-up each</p></div>" +
    rows +
    "<footer>" +
    escape(
      [
        machine.cpu,
        machine.arch,
        machine.memoryGiB + " GiB",
        machine.platform,
        "Node " + machine.node,
      ].join(" · "),
    ) +
    '<br>Full response times for completed requests, including wrong answers. Exact matches ignore outer whitespace only. Temperature 0, 32 token limit. A small sample is sensitive to caching and system load.</footer><section class="trials">' +
    detail +
    "</section></main></html>"
  );
}
