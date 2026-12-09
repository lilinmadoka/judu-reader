"""Compare unpadded JS/Python inputs independently of the ONNX runtimes."""
import json
from pathlib import Path
import sys

from models import tokenizer


def main(scratch):
    native = tokenizer(scratch / "models/ettin17")
    demo = json.loads((scratch / "browser-assets/demo.json").read_text())
    js = json.load(sys.stdin)
    count = 0
    for row in demo:
        expected = [native(row["marked"], sense["gloss"])["input_ids"] for sense in row["candidates"]]
        if expected != js[row["id"]]:
            raise ValueError("Python and JS IDs differ: " + row["id"])
        count += len(expected)
    print(f"Unpadded tokens agree for all {count} pairs.")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
