import { readFile, mkdir, writeFile } from "node:fs/promises";
import { run, report, validate } from "./core.js";
import { text } from "node:stream/consumers";
const demo = process.argv[2] === "--demo";
let results;
if (demo) {
  results = [
    {
      name: "Juniper",
      model: "demo / small",
      ms: 810,
      tokens: 34,
      usd: 0.000061,
      answer:
        "A solar eclipse happens when the Moon passes between Earth and the Sun. Its shadow falls on a small part of Earth.",
    },
    {
      name: "Cedar",
      model: "demo / medium",
      ms: 1240,
      tokens: 51,
      usd: 0.000102,
      answer:
        "Picture a lamp and a small ball. Even a tiny ball can hide the lamp if you hold it close to your eye. During a solar eclipse, the nearby Moon hides the distant Sun.",
    },
    {
      name: "Aspen",
      model: "demo / large",
      ms: 2060,
      tokens: 40,
      usd: 0.000192,
      answer:
        "During a solar eclipse, the Sun, Moon, and Earth line up. From inside the darkest part of the Moon’s shadow, the Sun’s bright face disappears.",
    },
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
if (results.some((r) => r.error)) process.exitCode = 1;
