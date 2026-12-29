import { benchmark, benchmarkHTML } from "./benchmark.js";
import { readFile, mkdir, writeFile } from "node:fs/promises";
if (!process.argv[2])
  throw Error("Usage: node bench.js endpoints.json [even repeats]");
const config = JSON.parse(await readFile(process.argv[2], "utf8"));
const result = await benchmark(config, Number(process.argv[3] ?? 4));
await mkdir("reports", { recursive: true, mode: 0o700 });
const base = "reports/bench-" + Date.now();
for (const [extension, data] of [
  ["json", JSON.stringify(result, null, 2) + "\n"],
  ["html", benchmarkHTML(result)],
]) {
  await writeFile(base + "." + extension, data, { mode: 0o600, flag: "wx" });
}
console.table(result.summaries);
console.log(base);
if ([...result.warmups, ...result.trials].some((t) => t.error))
  process.exitCode = 1;
