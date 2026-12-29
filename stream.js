export async function readStream(response, start) {
  const reader = response.body.pipeThrough(new TextDecoderStream());
  let answer = "",
    partial = "",
    usage,
    firstMs = null,
    finish_reason = null,
    done = false;
  function frame(line) {
    if (!line.startsWith("data:")) return;
    const text = line.slice(5).trim();
    if (text === "[DONE]") {
      done = true;
      return;
    }
    if (!text) return;
    const value = JSON.parse(text);
    if (value.error) throw Error("Stream error");
    const part = value.choices?.[0];
    if (part?.finish_reason) finish_reason = part.finish_reason;
    if (value.usage) usage = value.usage;
    const delta = part?.delta?.content;
    if (typeof delta === "string" && delta.length) {
      firstMs ??= Math.round(performance.now() - start);
      answer += delta;
    }
  }
  for await (const chunk of reader) {
    partial += chunk;
    const lines = partial.split("\n");
    partial = lines.pop();
    for (const line of lines) frame(line);
    if (done) break;
  }
  if (partial && !done) frame(partial);
  if (!done) throw Error("Truncated stream");
  return {
    choices: [{ message: { content: answer }, finish_reason }],
    usage,
    firstMs,
  };
}
