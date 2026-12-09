"""Serve the original application and an isolated loopback research preview."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]


def serve(work,port):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*args,**kwargs):
            super().__init__(*args,directory=str(ROOT),**kwargs)

        def translate_path(self,path):
            request=unquote(urlsplit(path).path)
            if request.startswith("/wsd-assets/"):
                allowed={"worker.bundle.js","demo.json","tokenizer.json","tokenizer_config.json",
                    "head.json","model_qint8_arm64.onnx","ort/ort-wasm-simd-threaded.wasm","ort/ort-wasm-simd-threaded.mjs"}
                name=request.removeprefix("/wsd-assets/")
                return str(work/"browser-assets"/(name if name in allowed else "missing"))
            return super().translate_path(path)

        def end_headers(self):
            request = urlsplit(self.path).path
            if request.startswith(("/research/dictionary-wsd/", "/wsd-assets/")):
                self.send_header("Content-Security-Policy", "connect-src 'self'; worker-src 'self'")
            super().end_headers()

        def log_message(self,fmt,*args):
            if len(args)>1 and str(args[1]) not in ("200","304"):
                super().log_message(fmt,*args)

    with ThreadingHTTPServer(("127.0.0.1",port),Handler) as server:
        print(server.server_port,flush=True)
        server.serve_forever()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scratch",type=Path)
    parser.add_argument("--port",type=int,default=0)
    args=parser.parse_args()
    serve(args.scratch.resolve(),args.port)
