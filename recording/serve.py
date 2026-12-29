"""Optional single-user loopback adapter for the recorded MLX comparison."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from mlx_lm import generate, load

config = json.loads(Path(__file__).with_name("endpoints.json").read_text())
models = {r["model"]: load(Path(sys.argv[1]) / r["model"]) for r in config}


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/v1/chat/completions" or self.headers.get("Origin"):
            return self.send_error(403)
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 < size <= 4096:
            return self.send_error(400)
        try:
            body = json.loads(self.rfile.read(size))
            model, tokenizer = models[body["model"]]
            prompt = tokenizer.apply_chat_template(
                body["messages"], tokenize=False, add_generation_prompt=True
            )
            answer = generate(model, tokenizer, prompt=prompt, max_tokens=32, verbose=False)
        except (ValueError, KeyError, TypeError):
            return self.send_error(400)
        data = json.dumps({"choices": [{"message": {"content": answer}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)


with HTTPServer(("127.0.0.1", 18762), Handler) as server:
    server.timeout = 90
    print("ready", flush=True)
    for _ in range(26):
        server.handle_request()
