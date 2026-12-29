import { readStream } from "./stream.js";
import { readFileSync } from "node:fs";
const styles = readFileSync(new URL("./report.css", import.meta.url), "utf8");
export function validate(list, env) {
  if (!Array.isArray(list) || list.length < 2 || list.length > 8)
    throw Error("Choose 2–8 endpoints.");
  for (const r of list) {
    const url = new URL(r.url);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !(
        url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      )
    )
      throw Error(
        "Use HTTPS or a loopback HTTP server without embedded credentials.",
      );
    if (![r.model, r.name].every((x) => typeof x === "string" && x.trim()))
      throw Error("Every entry needs a model and display name.");
    if (
      r.keyEnv &&
      (!/^MODELRACE_[A-Z0-9_]+$/.test(r.keyEnv) || !env[r.keyEnv])
    )
      throw Error("Set the requested MODELRACE_… variables.");
    for (const rate of [r.input, r.output, r.cached])
      if (rate !== undefined && (!Number.isFinite(rate) || rate < 0))
        throw Error("Rates must be nonnegative numbers.");
  }
}
export function cost(rate, u) {
  if (
    !u ||
    ![u.prompt_tokens, u.completion_tokens].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    rate.input == null ||
    rate.output == null
  )
    return null;
  const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
  if (!Number.isSafeInteger(cached) || cached < 0 || cached > u.prompt_tokens)
    return null;
  return (
    ((u.prompt_tokens - cached) * rate.input +
      cached * (rate.cached ?? rate.input) +
      u.completion_tokens * rate.output) /
    1e6
  );
}
export async function run(config, prompt, env, request = fetch) {
  validate(config, env);
  return send(config, prompt, env, request);
}
export async function trial(endpoint, prompt, env, request = fetch) {
  return (await send([endpoint], prompt, env, request, true))[0];
}
async function send(config, prompt, env, request, benchmark = false) {
  if (!prompt.trim() || prompt.length > 100000)
    throw Error("Provide 1–100,000 prompt characters on stdin.");
  return Promise.all(
    config.map(async (r) => {
      const start = performance.now();
      const result = { name: r.name, model: r.model };
      try {
        const res = await request(r.url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(90000),
          headers: {
            "Content-Type": "application/json",
            ...(r.keyEnv ? { Authorization: "Bearer " + env[r.keyEnv] } : {}),
          },
          body: JSON.stringify({
            model: r.model,
            max_tokens: benchmark ? 32 : 512,
            ...(benchmark ? { temperature: 0 } : {}),
            stream: benchmark && r.stream === true,
            ...(benchmark && r.stream === true
              ? { stream_options: { include_usage: true } }
              : {}),
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (!res.ok) return { ...result, error: "HTTP " + res.status };
        const streamed = benchmark && r.stream === true;
        const json = streamed ? await readStream(res, start) : await res.json();
        const answer = json.choices?.[0]?.message?.content;
        if (typeof answer !== "string" || !answer.trim())
          return { ...result, error: "Missing text response" };
        return {
          ...result,
          answer,
          ...(streamed
            ? {
                firstMs: json.firstMs,
                reportedTPS: Number.isFinite(json.usage?.generation_tps)
                  ? json.usage.generation_tps
                  : null,
                peakGB: Number.isFinite(json.usage?.peak_memory_gb)
                  ? json.usage.peak_memory_gb
                  : null,
              }
            : {}),
          ms: Math.round(performance.now() - start),
          tokens:
            Number.isSafeInteger(json.usage?.completion_tokens) &&
            json.usage.completion_tokens >= 0
              ? json.usage.completion_tokens
              : null,
          usd: cost(r, json.usage),
          finish:
            typeof json.choices[0].finish_reason === "string"
              ? json.choices[0].finish_reason
              : null,
        };
      } catch (e) {
        return {
          ...result,
          error:
            e.name === "TimeoutError"
              ? "Timed out"
              : "Network or response error",
        };
      }
    }),
  );
}
export const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function report(results, demo = false) {
  const completed = results.filter((r) => !r.error);
  const fastest =
    completed.length > 1 ? Math.min(...completed.map((r) => r.ms)) : null;
  const longest = Math.max(1, ...completed.map((r) => r.ms));
  function lane(r, i) {
    const number = String(i + 1).padStart(2, "0");
    const best = fastest !== null && r.ms === fastest;
    const time = (r.ms / 1000).toFixed(2);
    const progress = r.error ? 0 : (100 * r.ms) / longest;
    const details = r.error
      ? "<p class='failure'>No text returned. Billing status unknown.</p>"
      : `<div class="track"><i style="width:${progress}%"></i></div><small>${escape(r.tokens ?? "Unknown")} output tokens · ${escape(r.finish ?? "finish reason unavailable")}</small>`;
    return `<article class="${r.error ? "failed" : ""}">
   <span class="position">${number}</span>
   <div class="entry"><h2>${escape(r.name)}</h2><small>${escape(r.model)}</small></div>
   <div class="result"><div><strong>${r.error ? escape(r.error) : time + " s"}</strong>${best ? "<mark>Fastest</mark>" : ""}</div>${details}</div>
   <div class="answer">${r.error ? "<small>Response unavailable</small>" : `<pre>${escape(r.answer)}</pre><small>Estimated cost · ${r.usd == null ? "Unpriced" : "$" + r.usd.toFixed(6)}</small>`}</div></article>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>ModelRace · Timing report</title><style>${styles}</style></head><body><main>
  <header><h1><i aria-hidden="true"></i>ModelRace</h1><span>${demo ? "Offline example · Fictional data" : "Local report · " + new Date().toISOString()}</span></header>
  <div class="summary"><b>${completed.length} of ${results.length} endpoints returned text</b>
  ${demo ? "<p>Explain a solar eclipse to a ten-year-old.</p>" : ""}</div>
  <section aria-label="Results in configuration order">
  <div class="head"><span>No.</span><span>Endpoint</span><span>Full response time</span><span>Response &amp; cost</span></div>
  ${results.map(lane).join("")}</section>
  <footer>One concurrent request per endpoint. Bars compare elapsed time against the longest completed response. Costs use configured token rates. Keep private if answers contain sensitive information.</footer></main></body></html>`;
}
