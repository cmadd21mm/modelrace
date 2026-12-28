# ModelRace

**Run one prompt across several models.** Compare answers, response times and estimated costs from OpenAI-compatible endpoints in a local HTML report.

[**Open the sample report →**](https://cmadd21mm.github.io/modelrace/sample.html) · [All tools](https://cmadd21mm.github.io/)

**Node.js 24+** · Local HTML and JSON reports · No dependencies

![ModelRace walkthrough with sample data](demo.gif)

**Try this** — Start with the offline race. When you switch to live endpoints, each receives the full prompt and can charge for its response.

[View a still screenshot](preview.png)

## Run an offline race

Use Node.js 24 or later. There are no dependencies to install.

```sh
git clone https://github.com/cmadd21mm/modelrace.git
cd modelrace
npm test
npm run demo
```

Open the HTML file printed by the demo. Sample timings and answers are fictional. Each run also produces JSON for further analysis.

## Compare your own endpoints

Edit [example.json](example.json) to name two to eight models available on your local server. The example assumes a loopback server on port 11434. Each URL must be a complete OpenAI-compatible Chat Completions endpoint.

```sh
echo 'Explain a solar eclipse to a ten-year-old.' | node race.js --run example.json
```

For remote models, use HTTPS and set `keyEnv` to a dedicated variable name such as `MODELRACE_FIRST_KEY`. Supply its value through the environment. Review every URL and variable name before running a configuration. Each endpoint receives the full prompt and its selected credential. **Live calls can incur charges.** Redirects are disabled. Keep real keys out of JSON and Git.

### Reading results

Requests run concurrently, once per model, with `max_tokens` set to 512 and a 90-second timeout. Elapsed time includes the full response. One trial is sensitive to cold starts and shared hardware. Errors are isolated per endpoint and produce a nonzero exit code after the report is saved.

Set `input`, `output` and optionally `cached` in USD per million tokens. Missing cached rates use the input rate. Missing usage or rates show as unpriced. Estimates exclude non-token charges. Reports contain answers and model names. Model output can repeat the prompt. Keep the ignored `reports/` directory private.

## Related tools

[PromptCost](https://github.com/cmadd21mm/promptcost) · [MenuMeter](https://github.com/cmadd21mm/menumeter)

If ModelRace helped you, consider starring this repository so others can find it.

## Contributing

Bug reports are welcome. Include your Node.js version, steps to reproduce and a small synthetic example. Keep credentials and personal data out of issues. Include a regression test with behavior changes.

[MIT license](LICENSE)
