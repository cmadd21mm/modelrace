# ModelRace

## Streaming results on Apple silicon

[Read the 30-prompt report](https://cmadd21mm.github.io/modelrace/streamed.html) · [Inspect the 120 measurements](recording/streamed.json) · [Repeat the run](recording/README.md)

| SmolLM2 | First text | Full response | p95 response | End-to-end tokens/s | Exact answers |
| --- | ---: | ---: | ---: | ---: | ---: |
| 135M 8-bit | 23 ms | 85 ms | 161 ms | 192.8 | 0/60 |
| 360M 6-bit | 31 ms | 65.5 ms | 145 ms | 126.9 | 2/60 |

All columns except p95 and counts are medians. The smaller model started responding sooner yet took longer to finish. More output tokens per second can still mean a longer wait for a verbose answer. Both models often supplied explanations when the caller needed a single value. Only one of the 30 distinct prompts produced an exact match, on both repetitions for the larger model. This tests strict output contracts on very small models with a 32-token limit. It cannot rank overall reasoning ability.

## Run your own suite

~~~sh
node bench.js --discover > local.json
# Review the output and retain exactly two local chat models.
node bench.js local.json 2 --suite suite.json --stream
node bench.js --compare reports/earlier.json reports/later.json
~~~

Discovery reads model lists on loopback ports 11434 and 1234. Check that both models are chat-capable and the servers run locally. The [suite](suite.json) has six tasks each for arithmetic, code reading, JSON extraction, instructions and plain text extraction. Supply 1–100 objects with prompt, expected and optional category. Expected answers are text and never executed. Replace suite.json with a smaller set to reduce calls. Two repetitions of 30 prompts across two endpoints require 122 requests including warm-ups.

Streaming requires Chat Completions SSE with a final [DONE] marker. First text measures the first nonempty content delta observed by the client. A server may buffer multiple tokens. End-to-end throughput divides reported completion tokens by total elapsed seconds, including prompt processing. The optional adapter also reports its own generation rate. Missing usage stays blank. Omit --stream for non-streaming servers. Comparison requires matching models, prompts and settings. Review system load and machine metadata separately.

## Original three-prompt run

[Read a measured local run](https://cmadd21mm.github.io/modelrace/benchmark.html) · [Inspect all 24 trials and both warm-ups](recording/trials.json) · [Reproduce the setup](recording/README.md)

Two local models answered the same three prompts four times each. Both returned 17 + 25 = 42 when asked for just the integer. The math is right. A program expecting a single integer would reject both responses.

| SmolLM2 Instruct | Median | p95 | Exact output | Request failures |
| --- | ---: | ---: | ---: | ---: |
| 135M, 8-bit | 54.5 ms | 145 ms | 0/12 | 0 |
| 360M, 6-bit | 49 ms | 65 ms | 4/12 | 0 |

On the first country-code trial the faster response took 49 ms and said JAPAN. The expected answer was JP. Neither model got that task right. Only the larger model returned the requested single word on the extraction task. These are three format checks on one machine. Repeating a prompt measures timing variation, not additional independent reasoning tasks.

![Recorded local timings and exact matches](preview.png)

## Run a local benchmark

Use Node.js 24+ and two models already served on loopback. Edit [example.json](example.json) to match the installed names and port.

~~~sh
node bench.js example.json 4
~~~

Choose 2–20 repetitions in even steps. Four sends 26 requests including a warm-up per endpoint. Each prompt alternates which model goes first. Only one request runs at a time. Both endpoints must be local and keyless. A local proxy could still forward requests, so check your server.

The HTML report and JSON file in reports/ include raw answers and machine specifications. Timing covers the full response. Median and nearest-rank p95 include completed responses even when incorrect. Warm-ups and failures are excluded from timing. Only outer whitespace is ignored for matching. Failures count against the exact-match fraction and set a nonzero exit code. A wrong answer by itself does not fail the command.

## One-off comparison

Send one prompt to 2–8 Chat Completions endpoints and compare the answers in a local HTML file. JSON results are saved alongside it. Node.js 24+ is the only dependency.

```sh
git clone https://github.com/cmadd21mm/modelrace.git
cd modelrace
npm test
npm run demo
```

The [offline example](https://cmadd21mm.github.io/modelrace/sample.html) shows two answers and an HTTP 429. Its timings, models and answers are fictional. The test suite also runs the CLI against a loopback HTTP server to check partial failures.

## Compare your own endpoints

Edit [example.json](example.json) to name two to eight models available on your local server. The example assumes a loopback server on port 11434. Each URL must be a complete OpenAI-compatible Chat Completions endpoint.

```sh
echo 'Explain a solar eclipse to a ten-year-old.' | node race.js --run example.json
```

For remote models, use HTTPS and set `keyEnv` to a dedicated variable name such as `MODELRACE_FIRST_KEY`. Supply its value through the environment. Review every URL and variable name before running a configuration. Each endpoint receives the full prompt and its selected credential. **Live calls can incur charges.** Redirects are disabled. Keep real keys out of JSON and Git.

## Read the one-off report

Requests run concurrently, once per model, with `max_tokens` set to 512 and a 90-second timeout. Elapsed time includes the full response. One trial is sensitive to cold starts and shared hardware. Errors are isolated per endpoint and produce a nonzero exit code after the report is saved.

Set `input`, `output` and optionally `cached` in USD per million tokens. Missing cached rates use the input rate. Missing usage or rates show as unpriced. Estimates exclude non-token charges. Reports contain answers and model names. Model output can repeat the prompt. Keep the ignored `reports/` directory private.

Rows stay in configuration order. The longest completed request fills the timing bar and shorter bars use the same scale. The fastest label requires at least two answers. The tool measures elapsed time to the full response. It does not score correctness. A failed request gives no information about billing.
