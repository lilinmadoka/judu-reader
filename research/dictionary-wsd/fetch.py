"""Download explicitly selected benchmark resources with a fixed digest."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile


def matches(path,record):
    if not path.is_file() or path.stat().st_size!=record["bytes"]:
        return False
    digest=hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda:stream.read(1048576),b""):
            digest.update(block)
    return digest.hexdigest()==record["sha256"]


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("scratch",type=Path)
    p.add_argument("--models",action="store_true",help="also obtain inference assets")
    p.add_argument("--mirror",action="store_true",help="use documented HF mirror only; hashes still required")
    args=p.parse_args()
    anchor=Path(__file__).resolve().parent
    for record in json.loads((anchor/"assets.lock.json").read_text()):
        if record["group"]=="models" and not args.models:
            continue
        destination=args.scratch/record["path"]
        if matches(destination,record):
            print("Verified",record["path"])
            continue
        destination.parent.mkdir(exist_ok=True,parents=True)
        url=record.get("mirror") if args.mirror and record.get("mirror") else record["url"]
        with tempfile.TemporaryDirectory(dir=destination.parent,prefix="stage-") as directory:
            tmp=Path(directory)/"download"
            subprocess.run(["curl","--fail","--silent","--show-error","--location","--retry","2",
                            "--max-time","180",url,"--output",str(tmp)],check=True)
            if not matches(tmp,record):
                raise ValueError("Unexpected download digest: "+record["path"])
            tmp.replace(destination)
        print("Verified",record["path"])


if __name__=="__main__":
    main()
