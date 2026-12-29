export async function discover(request = fetch) {
  const found = [];
  for (const [name, port] of [
    ["Ollama", 11434],
    ["LM Studio", 1234],
  ]) {
    const base = "http://127.0.0.1:" + port + "/v1";
    try {
      const res = await request(base + "/models", {
        signal: AbortSignal.timeout(2500),
        redirect: "error",
      });
      if (!res.ok) continue;
      for (const r of (await res.json()).data)
        if (typeof r.id === "string" && r.id.trim())
          found.push({
            name: name + " / " + r.id,
            model: r.id,
            url: base + "/chat/completions",
          });
    } catch {}
  }
  return found;
}
export function compareRuns(a, b) {
  const signature = (x) =>
    JSON.stringify([
      x.tasks.map((t) => [t.prompt, t.expected]),
      x.policy.repeats,
      x.policy.maxTokens,
      x.policy.temperature,
      !!x.policy.stream,
      x.summaries.map((s) => s.model),
    ]);
  if (signature(a) !== signature(b))
    throw Error(
      "Match prompts, model order, settings and trial counts before comparing.",
    );
  return a.summaries.map((s, i) => {
    const next = b.summaries[i];
    return {
      model: s.model,
      medianDeltaMs:
        s.medianMs == null || next.medianMs == null
          ? null
          : next.medianMs - s.medianMs,
      correctDelta: next.correct - s.correct,
      failureDelta: next.failures - s.failures,
    };
  });
}
