"""Build and serve the research prototype and the unmodified baseline on loopback."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
from urllib.parse import urlsplit

STUDY = Path(__file__).resolve().parent
ROOT = STUDY.parents[2]
ROUTE = "/research/dictionary-wsd/phase-1-1/"


def serve(port):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*args,**kwargs):
            super().__init__(*args,directory=str(ROOT),**kwargs)

        def end_headers(self):
            if urlsplit(self.path).path.startswith(ROUTE):
                self.send_header("Content-Security-Policy","connect-src 'self'; worker-src 'self' blob:")
            super().end_headers()

        def log_message(self,format,*args):
            if len(args)>1 and str(args[1]) not in ("200","304"):
                super().log_message(format,*args)

    with ThreadingHTTPServer(("127.0.0.1",port),Handler) as http:
        print(http.server_port,flush=True)
        http.serve_forever()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=18770)
    parser.add_argument("--no-build",action="store_true")
    args=parser.parse_args()
    if not args.no_build:
        subprocess.run(["node",str(STUDY/"build.mjs")], check=True)
    serve(args.port)
