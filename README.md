# ModelRace

Send one prompt to 2–8 Chat Completions endpoints and compare the answers in a local HTML file. JSON results are saved alongside it. Node.js 24+ is the only dependency.

```sh
git clone https://github.com/cmadd21mm/modelrace.git
cd modelrace
npm test
npm run demo
```

The [offline example](https://cmadd21mm.github.io/modelrace/sample.html) shows two answers and an HTTP 429. Its timings, models and answers are fictional. The test suite also runs the CLI against a loopback HTTP server to check partial failures.

![ModelRace timing report with two responses and one failed request](preview.png)

## Compare your own endpoints

Edit [example.json](example.json) to name two to eight models available on your local server. The example assumes a loopback server on port 11434. Each URL must be a complete OpenAI-compatible Chat Completions endpoint.

```sh
echo 'Explain a solar eclipse to a ten-year-old.' | node race.js --run example.json
```

For remote models, use HTTPS and set `keyEnv` to a dedicated variable name such as `MODELRACE_FIRST_KEY`. Supply its value through the environment. Review every URL and variable name before running a configuration. Each endpoint receives the full prompt and its selected credential. **Live calls can incur charges.** Redirects are disabled. Keep real keys out of JSON and Git.

## Read the report

Requests run concurrently, once per model, with `max_tokens` set to 512 and a 90-second timeout. Elapsed time includes the full response. One trial is sensitive to cold starts and shared hardware. Errors are isolated per endpoint and produce a nonzero exit code after the report is saved.

Set `input`, `output` and optionally `cached` in USD per million tokens. Missing cached rates use the input rate. Missing usage or rates show as unpriced. Estimates exclude non-token charges. Reports contain answers and model names. Model output can repeat the prompt. Keep the ignored `reports/` directory private.

Rows stay in configuration order. The longest completed request fills the timing bar and shorter bars use the same scale. The fastest label requires at least two answers. The tool measures elapsed time to the full response. It does not score correctness. A failed request gives no information about billing.
