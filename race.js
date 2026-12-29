import { readFile, mkdir, writeFile } from "node:fs/promises";
import { run, report, validate } from "./core.js";
import { text } from "node:stream/consumers";
const demo = process.argv[2] === "--demo";
let results;
if (demo) {
  results = [
    {
      name: "Local A",
      model: "demo / short",
      ms: 810,
      tokens: 12,
      usd: 0,
      finish: "stop",
      answer: "The Moon blocks our view of the Sun.",
    },
    {
      name: "Remote B",
      model: "demo / long",
      ms: 1240,
      tokens: 35,
      usd: null,
      finish: "stop",
      answer:
        "The Moon passes between Earth and the Sun. If you stand inside the Moon's shadow, the Sun seems to go dark for a little while.",
    },
    { name: "Remote C", model: "demo / busy", error: "HTTP 429" },
  ];
} else {
  if (process.argv[2] !== "--run" || !process.argv[3]) {
    console.error(
      "node race.js --demo  OR  node race.js --run endpoints.json < prompt.txt",
    );
    process.exit(1);
  }
  let config;
  try {
    config = JSON.parse(await readFile(process.argv[3], "utf8"));
  } catch {
    console.error("Check the configuration path and JSON syntax.");
    process.exit(1);
  }
  validate(config, process.env);
  for (const r of config)
    console.error("Sending one request to", new URL(r.url).origin, r.model);
  results = await run(config, await text(process.stdin), process.env);
}
await mkdir("reports", { recursive: true, mode: 0o700 });
const base = "reports/" + (demo ? "sample" : "race") + "-" + Date.now();
await writeFile(base + ".html", report(results, demo), {
  flag: "wx",
  mode: 0o600,
});
await writeFile(base + ".json", JSON.stringify(results, null, 2), {
  flag: "wx",
  mode: 0o600,
});
console.table(results.map(({ answer, ...rest }) => rest));
console.log("Saved", base + ".html", "and", base + ".json");
if (!demo && results.some((r) => r.error)) process.exitCode = 1;
