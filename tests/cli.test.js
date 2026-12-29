import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { text } from "node:stream/consumers";

test("an HTTP error preserves the other answer and sets a failing exit status", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "modelrace-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const requests = [];
  const server = createServer(async (req, res) => {
    const body = JSON.parse(await text(req));
    requests.push(body);
    if (body.model === "busy")
      return res.writeHead(429).end("private error body");
    res.end(
      JSON.stringify({
        choices: [
          {
            message: { content: "<answer>42</answer>" },
            finish_reason: "stop",
          },
        ],
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url =
    "http://127.0.0.1:" + server.address().port + "/v1/chat/completions";
  await writeFile(
    join(cwd, "test.json"),
    JSON.stringify(
      ["ok", "busy"].map((model) => ({ name: model, url, model })),
    ),
  );
  const cli = spawn(
    process.execPath,
    [
      fileURLToPath(new URL("../race.js", import.meta.url)),
      "--run",
      "test.json",
    ],
    { cwd },
  );
  cli.stdin.end("private question");
  const [code] = await once(cli, "close");
  assert.equal(code, 1);
  assert.equal(requests.length, 2);
  for (const body of requests)
    assert.equal(body.messages[0].content, "private question");
  const dir = join(cwd, "reports"),
    files = await readdir(dir);
  assert.equal(files.length, 2);
  const report = await readFile(
    join(
      dir,
      files.find((f) => f.endsWith(".html")),
    ),
    "utf8",
  );
  assert.match(report, /1 of 2 endpoints returned text/);
  assert.match(report, /&lt;answer&gt;42/);
  assert.match(report, /HTTP 429/);
  assert.doesNotMatch(report, /Fastest|private question|private error body/);
});
