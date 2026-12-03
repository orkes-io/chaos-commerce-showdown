#!/usr/bin/env python3
"""Signing proxy that lets the sandboxes call Amazon Ergo on Bedrock without AWS credentials.

OpenCode on a sandbox sends ordinary Bedrock Runtime requests, with a dummy bearer key,
to http://127.0.0.1:18080. On the sandbox that port is an SSH reverse tunnel back to this
proxy on your machine (`make bedrock-tunnels`). The proxy signs each request (SigV4) with
your local AWS CLI credentials and forwards it to Bedrock, and the response streams back.

- Only POST /model/<allowed model>/converse and /converse-stream are forwarded. Anything
  else gets a 403, so a sandbox can't use your credentials for another model or API.
- Credentials come from `aws configure export-credentials` (the CLI renews them) and never
  leave this process. The region comes from your AWS CLI config or AWS_REGION.
- Listens on 127.0.0.1 only. Logs method, path, status, size, time and token usage, never
  headers, prompts or responses. PROXY_DEBUG=1 also logs each request's inference settings.
- GET /healthz returns 200 when local credentials load (no AWS call), 503 when they don't.

usage: bedrock_proxy.py [port]   (needs botocore; `make proxy` sets up a venv and runs it)
env:   PROXY_MODELS  comma-separated model IDs to allow (default us.amazon.ergo-1.0)
"""
import datetime
import http.client
import json
import os
import re
import ssl
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import botocore.session
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest
from botocore.credentials import Credentials

MODELS = {m.strip() for m in os.environ.get("PROXY_MODELS", "us.amazon.ergo-1.0").split(",") if m.strip()}
ALLOWED = re.compile(r"^/model/([A-Za-z0-9.:_-]+)/(converse|converse-stream)$")
FORWARD = {
    "content-type", "accept", "x-amzn-bedrock-accept", "x-amzn-bedrock-content-type",
    "x-amzn-bedrock-trace", "x-amzn-bedrock-performanceconfig-latency",
}
HOP = {"transfer-encoding", "connection", "content-length", "keep-alive"}
USAGE_RE = re.compile(rb'"(inputTokens|outputTokens|cacheReadInputTokens|cacheWriteInputTokens)":(\d+)')
DEBUG = os.environ.get("PROXY_DEBUG") == "1"

REGION = os.environ.get("AWS_REGION") or botocore.session.Session().get_config_variable("region")
if not REGION:
    sys.exit("bedrock_proxy: no AWS region; set one in your AWS CLI config or export AWS_REGION")
HOST = f"bedrock-runtime.{REGION}.amazonaws.com"

_lock = threading.Lock()
_creds = None
_expires = 0.0
_totals = {"requests": 0, "inputTokens": 0, "outputTokens": 0, "cacheReadInputTokens": 0, "cacheWriteInputTokens": 0}


def credentials() -> Credentials:
    """Current credentials from the AWS CLI, cached until 2 minutes before they expire."""
    global _creds, _expires
    with _lock:
        if _creds is None or time.time() > _expires - 120:
            out = subprocess.run(["aws", "configure", "export-credentials", "--format", "process"],
                                 capture_output=True, text=True, check=True, timeout=60).stdout
            d = json.loads(out)
            _creds = Credentials(d["AccessKeyId"], d["SecretAccessKey"], d.get("SessionToken"))
            exp = d.get("Expiration")
            _expires = (datetime.datetime.fromisoformat(exp.replace("Z", "+00:00")).timestamp()
                        if exp else time.time() + 600)
        return _creds


def log(msg: str) -> None:
    print(f"{time.strftime('%H:%M:%S')} {msg}", flush=True)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def _reply(self, status: int, message: str) -> None:
        body = json.dumps({"message": message}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _drain(self) -> None:
        n = int(self.headers.get("Content-Length") or 0)
        if n:
            self.rfile.read(n)

    def do_GET(self):
        if self.path == "/healthz":
            try:
                credentials()
            except Exception:  # noqa: BLE001
                self._reply(503, "no AWS credentials")
                return
            self._reply(200, "ok")
            return
        log(f"GET {self.path} -> 403 (blocked)")
        self._reply(403, "blocked by bedrock_proxy")

    def do_POST(self):
        m = ALLOWED.match(self.path)
        if not m or m.group(1) not in MODELS:
            self._drain()
            log(f"POST {self.path} -> 403 (blocked)")
            self._reply(403, "blocked by bedrock_proxy: only the allowed model's Converse calls are forwarded")
            return
        t0 = time.time()
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else b""
        headers = {k: v for k, v in self.headers.items() if k.lower() in FORWARD}
        try:
            req = AWSRequest(method="POST", url=f"https://{HOST}{self.path}", data=body, headers=headers)
            SigV4Auth(credentials(), "bedrock", REGION).add_auth(req)
            conn = http.client.HTTPSConnection(HOST, timeout=900, context=ssl.create_default_context())
            conn.request("POST", self.path, body=body, headers=dict(req.headers.items()))
            resp = conn.getresponse()
        except Exception as e:  # noqa: BLE001
            log(f"POST {self.path} -> 502 ({type(e).__name__})")
            self._reply(502, f"bedrock_proxy could not reach Bedrock ({type(e).__name__})")
            return
        self.send_response(resp.status)
        for k, v in resp.getheaders():
            if k.lower() not in HOP:
                self.send_header(k, v)
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()
        size, tail = 0, b""
        try:
            while True:
                chunk = resp.read1(65536)
                if not chunk:
                    break
                size += len(chunk)
                tail = (tail + chunk)[-16384:]  # usage arrives in the last event
                self.wfile.write(f"{len(chunk):X}\r\n".encode() + chunk + b"\r\n")
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            log(f"POST {self.path} client went away after {size}B")
        finally:
            conn.close()
        usage = {k.decode(): int(v) for k, v in USAGE_RE.findall(tail)}
        with _lock:
            _totals["requests"] += 1
            for k, v in usage.items():
                _totals[k] += v
            totals = dict(_totals)
        log(f"POST {self.path} -> {resp.status} {size}B {time.time() - t0:.1f}s usage={usage} totals={totals}")
        if DEBUG:
            # Settings only: never the prompt, messages or tool results.
            try:
                req_json = json.loads(body or b"{}")
            except ValueError:
                req_json = {}
            fields = {k: req_json.get(k) for k in ("additionalModelRequestFields", "inferenceConfig",
                                                   "performanceConfig") if k in req_json}
            print(f"    request keys={sorted(req_json)} fields={json.dumps(fields)}", flush=True)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 18080
    log(f"bedrock proxy on 127.0.0.1:{port}, forwarding {', '.join(sorted(MODELS))} Converse calls to Bedrock Runtime")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
