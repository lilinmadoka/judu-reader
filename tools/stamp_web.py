"""Version the PWA cache against the deployed entry and its dependencies."""

import base64
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
ENTRY = "index.html"
EXTRA = ("manifest.webmanifest", "icon-192.png", "icon-512.png", "示例导入.json", "导入说明.md")
REFS = re.compile(r'(?:\b(?:src|href)="([^"]+)"|url\(["\x27]?([^"\x27)]+))')
BLOCK = re.compile(r"(?<=/\* begin asset revision \*/\n).*?(?=\n/\* end asset revision \*/)", re.S)


def referenced_files(content):
    for match in REFS.finditer(content):
        url = urlsplit(match[1] or match[2])
        if url.scheme or url.netloc or not url.path:
            continue
        path = unquote(url.path).removeprefix("./")
        if Path(path).name != path:
            raise ValueError(f"Unexpected PWA asset path {path}")
        yield path


def stamp():
    worker = ROOT / "service-worker.js"
    source = worker.read_text(encoding="utf-8")
    files = {ENTRY, *EXTRA, *referenced_files((ROOT / ENTRY).read_text(encoding="utf-8"))}
    for style in [name for name in files if name.endswith(".css")]:
        files.update(referenced_files((ROOT / style).read_text(encoding="utf-8")))
    assets = {
        "./" + name: "sha256-" + base64.b64encode(hashlib.sha256((ROOT / name).read_bytes()).digest()).decode("ascii")
        for name in sorted(files)
    }
    manifest = json.dumps(assets, ensure_ascii=False, separators=(",", ":"))
    fingerprint = hashlib.sha256((BLOCK.sub("", source) + manifest).encode("utf-8")).hexdigest()[:16]
    assignment = f'const webBuild = {{"revision":"{fingerprint}","assets":{manifest}}};'
    generated, count = BLOCK.subn(lambda _: assignment, source)
    if count != 1:
        raise ValueError("Missing service worker asset revision block")
    worker.write_text(generated, encoding="utf-8")
    return fingerprint


if __name__ == "__main__":
    print(stamp())
