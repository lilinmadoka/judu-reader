"""Serve the public reader locally on a loopback address."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class JuDuServer(ThreadingHTTPServer):
    request_queue_size = 32


JuDuHandler = partial(SimpleHTTPRequestHandler, directory=ROOT)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8768)
    args = parser.parse_args()
    with JuDuServer(("127.0.0.1", args.port), JuDuHandler) as server:
        print(f"句读 · http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
