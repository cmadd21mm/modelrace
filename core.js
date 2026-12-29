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
            max_tokens: 512,
            stream: false,
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (!res.ok) return { ...result, error: "HTTP " + res.status };
        const json = await res.json();
        const answer = json.choices?.[0]?.message?.content;
        if (typeof answer !== "string" || !answer.trim())
          return { ...result, error: "Missing text response" };
        return {
          ...result,
          answer,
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
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function report(results, demo = false) {
  const completed = results.filter((r) => !r.error);
  const fastest =
    completed.length > 1 ? Math.min(...completed.map((r) => r.ms)) : null;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>ModelRace · Comparison</title><style>
*{box-sizing:border-box}body{background:#f5f4ee;color:#21241f;margin:0;font:16px/1.55 system-ui}main{max-width:1450px;margin:auto;padding:5vw}header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{font-size:21px;font-weight:720;letter-spacing:-.04em}small{font:12px ui-monospace,monospace;color:#565951;letter-spacing:0}
h1{font:normal clamp(36px,5vw,60px)/1.1 Georgia,serif;letter-spacing:-.055em;margin:40px 0 20px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(305px,100%),1fr));gap:18px}
article{background:#fff;border-radius:12px;padding:25px;box-shadow:0 8px 30px #282b1d08;min-width:0;overflow-wrap:anywhere}h2{margin:0;font-size:22px;letter-spacing:-.035em}strong{font-size:34px;letter-spacing:-.05em}aside{margin:22px 0 12px}mark{background:#deee97;padding:5px 11px;border-radius:20px;font-size:12px}pre{font:16px/1.75 system-ui;white-space:pre-wrap;border-top:1px solid #2221;padding-top:20px}footer{margin:26px 0;color:#4c514b;font-size:14px}
</style></head><body><main><header>⚑ ModelRace<small>${demo ? "OFFLINE EXAMPLE · FICTIONAL DATA" : "LOCAL REPORT · " + new Date().toISOString()}</small></header>
<h1>${completed.length} of ${results.length} endpoints returned text</h1>
${demo ? "<p>Sample prompt · Explain a solar eclipse to a ten-year-old.</p>" : ""}
<div class="grid">${results
    .map(
      (
        r,
      ) => `<article><div class="row"><h2>${escape(r.name)}</h2>${fastest !== null && r.ms === fastest ? "<mark>Fastest</mark>" : ""}</div><small>${escape(r.model)}</small>
${r.error ? `<p><b>${escape(r.error)}</b></p><p>No text returned. Billing status unknown.</p>` : `<aside class="row"><strong>${(r.ms / 1000).toFixed(2)} s</strong><b>${r.usd == null ? "Unpriced" : "$" + r.usd.toFixed(6)}</b></aside><small>${escape(r.tokens ?? "Unknown")} output tokens · ${escape(r.finish ?? "finish reason unavailable")}</small><pre>${escape(r.answer)}</pre>`}</article>`,
    )
    .join("")}</div>
<footer>Time to complete response · One concurrent request per model · Estimated text costs from configured rates. Keep this report private if answers contain sensitive information.</footer></main></body></html>`;
}
