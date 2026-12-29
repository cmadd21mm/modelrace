# Reproduce the SmolLM2 comparison

This run used MLX-LM 0.32.2, MLX 0.33.0, Python 3.12 and two local quantizations on Apple silicon. See [trials.json](trials.json) for the timestamp, CPU, memory, Node version, prompts, answers, order and timings. The two models stay loaded together. The loopback adapter uses greedy generation, 32 tokens maximum, one chat turn and no shared prompt cache. It omits token usage and finish metadata. Full responses can hit the token limit.

Use the following optional setup on an Apple silicon Mac with uv and Node.js 24+. Run from the repository root. The two public weight files total about 437 MB. These commands also download Python dependencies. Use a fresh folder for the model files.

~~~sh
models=$(mktemp -d)
uv run --python 3.12 --with huggingface_hub python - "$models" <<'PY'
from huggingface_hub import snapshot_download
from pathlib import Path
import sys
for name, revision in [
    ("SmolLM2-135M-Instruct-8bit", "0f0d9b8218915bc34d401e1a340b8c049d300d5e"),
    ("SmolLM2-360M-Instruct-6bit", "642affd1f9e387d1b56c745894afc83795aebe1d"),
]:
    snapshot_download("mlx-community/" + name, revision=revision,
                      local_dir=Path(sys.argv[1]) / name,
                      allow_patterns=["*.json", "*.txt", "*.safetensors"])
PY
HF_HUB_OFFLINE=1 uv run --python 3.12 --with mlx-lm==0.32.2 --with mlx==0.33.0 python recording/serve.py "$models"
~~~

When the adapter prints ready, run this in another terminal at the repository root.

~~~sh
node bench.js recording/endpoints.json 4
~~~

To repeat the newer [30-prompt run](streamed.json), start a fresh server with 122 as the request count. This records both streamed usage and first content arrival. Peak MLX memory is the high-water mark of the process with both models loaded, never a per-model footprint.

~~~sh
HF_HUB_OFFLINE=1 uv run --python 3.12 --with mlx-lm==0.32.2 --with mlx==0.33.0 python recording/serve.py "$models" 122
# In the other terminal
node bench.js recording/endpoints.json 2 --suite suite.json --stream
~~~

The adapter listens only on 127.0.0.1, accepts 26 requests by default and exits. Use Ctrl-C if interrupted. Cold starts, competing workloads, model quantization and reply lengths affect elapsed time. A p95 over twelve completions is simply the slowest observed completion here.
