"""Optional single-user loopback adapter for the recorded MLX comparison."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from mlx_lm import generate, stream_generate, load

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
            if body.get("stream"):
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()

                def event(data):
                    self.wfile.write(("data: " + json.dumps(data) + "\n\n").encode())
                    self.wfile.flush()

                for part in stream_generate(model, tokenizer, prompt=prompt, max_tokens=32):
                    event({"choices": [{"delta": {"content": part.text}, "finish_reason": part.finish_reason}]})
                event({"choices": [], "usage": {"completion_tokens": part.generation_tokens,
                       "prompt_tokens": part.prompt_tokens, "generation_tps": part.generation_tps,
                       "peak_memory_gb": part.peak_memory}})
                self.wfile.write(b"data: [DONE]\n\n")
                return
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
    for _ in range(int(sys.argv[2]) if len(sys.argv)>2 else 26):
        server.handle_request()
