"""Build the open reader and its shared, data-free desktop update template."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from tools.build_offline import ROOT, OFFLINE_RESOURCES, build as build_offline, inline_page, standalone_entry

WEB = ROOT
HTML = "index.html"
WINDOWS_LOCAL_SCRIPTS = {
    "library": "prototype-library-data.js",
    "dictionary": "prototype-dictionary-data.js",
    "exam-vocabulary": "prototype-cet4-data.js",
    "word-family": "prototype-word-family.js",
}
WINDOWS_PROGRAM_SCRIPTS = {
    "prototype-library.js", "prototype-library-view.js", "prototype-reader-settings.js", "prototype-transfer.js", "prototype-import-panel.js",
    "prototype-exam-vocabulary.js", "prototype-dictionary.js", "prototype-motion.js",
    "prototype-tape.js", "prototype-folios.js", "prototype-pronunciation.js",
    "prototype-relax-scene.js", "prototype-relax-view.js", "prototype-relax-rain.js", "prototype-study-clock.js", "prototype-study-log.js", "prototype-study-home.js",
    "prototype-fsrs.js", "prototype-review-memory.js",
    "prototype-article-review.js", "prototype-book-camera.js", "prototype-books.js",
    "prototype-word-relations.js", "prototype-word-learning.js", "prototype-word-discrimination.js",
    "prototype-review-catalog.js", "prototype-learning-state.js", "prototype-desktop-update.js",
    "prototype-reader-navigation.js", "prototype-reader.js", "prototype-reader-start.js",
}
WINDOWS_STORAGE = (
    'const importStorage = "judu-reader.imported-papers.v1";\n'
    'const readingStorage = "judu-reader.reading.v1";'
)


def windows_slot(name):
    return f"<!--judu:local:{name}:start--><!--judu:local:{name}:end-->"


def replace_once(text, pattern, replacement, *, flags=0):
    updated, count = re.subn(pattern, lambda _: replacement, text, flags=flags)
    if count != 1:
        raise ValueError(f"Expected one marker for {pattern!r}, found {count}")
    return updated


def reader_version(source):
    match = re.search(r'<meta name="judu-version" content="(\d+\.\d+\.\d+)">', source)
    if not match:
        raise ValueError("Reader version metadata missing")
    return match[1]


def windows_program_page():
    source = standalone_entry((WEB / HTML).read_text(encoding="utf-8"))
    version = reader_version(source)
    for name in ("material", "dictionary-data"):
        source = replace_once(source, rf'<script type="application/json" id="{name}">.*?</script>',
                              windows_slot(name), flags=re.S)
    for name, filename in WINDOWS_LOCAL_SCRIPTS.items():
        source = replace_once(source, rf'<script src="{re.escape(filename)}(?:\?v=[a-f0-9]+)?"></script>',
                              windows_slot(name))
    external = re.findall(r'<script\b[^>]*\bsrc="([^"]+)"', source)
    unknown = {url.removeprefix("./").split("?", 1)[0] for url in external} - WINDOWS_PROGRAM_SCRIPTS
    if unknown or re.search(r'<script\b[^>]*\btype="application/json"', source):
        raise ValueError(f"Review new data and script references before publishing: {sorted(unknown)}")
    source = replace_once(source, r"^<!doctype html>",
                          f"<!doctype html>\n<!--judu:windows-program:{version}-->")
    license_files = [ROOT / "LICENSE",
                     WEB / "prototype-book-font-license.txt",
                     WEB / "prototype-book-renderer-license.txt",
                     WEB / "prototype-fsrs-license.txt"]
    notices = "\n\n".join(path.read_text(encoding="utf-8").strip() for path in license_files)
    if "-->" in notices:
        raise ValueError("Cannot embed the program license notices in an HTML comment")
    source = replace_once(source, r"</html>\s*$", f"<!--\n{notices}\n-->\n</html>\n")
    page = inline_page(WEB, HTML, source=source)
    return replace_once(page, re.escape(WINDOWS_STORAGE),
                        f'</script>\n{windows_slot("storage")}\n<script>\n"use strict";')


def write_windows_launcher(package):
    helper = ROOT / "windows"
    package.writestr("Upgrade-JuDu.ps1", (helper / "Upgrade-JuDu.ps1").read_text(encoding="utf-8").encode("utf-8-sig"))
    package.writestr("files/Open-JuDu.ps1", (helper / "Open-JuDu.ps1").read_text(encoding="utf-8").encode("utf-8-sig"))
    icon = (ROOT / "icon-192.png").read_bytes()
    package.writestr("files/JuDu.ico", struct.pack("<HHHBBBBHHII", 0, 1, 1, 192, 192, 0, 0,
                                                 1, 32, len(icon), 22) + icon)


def build_windows_program_update(output, key, template, version):
    if not key or not key.is_file():
        raise ValueError("Pass the local signing key using --update-signing-key")
    modulus = subprocess.check_output(["openssl", "rsa", "-in", str(key), "-noout", "-modulus"], text=True)
    pin = base64.b64encode(bytes.fromhex(modulus.strip().removeprefix("Modulus="))).decode("ascii")
    launcher = (ROOT / "windows" / "Open-JuDu.ps1").read_text(encoding="utf-8")
    if f"$signingModulus = '{pin}'" not in launcher:
        raise ValueError("Signing key does not match the public key installed with the launcher")
    manifest = json.dumps({
        "format": "judu-windows-program-v1",
        "version": version,
        "sha256": hashlib.sha256(template).hexdigest(),
    }, separators=(",", ":")).encode("utf-8")
    signature = subprocess.check_output(["openssl", "dgst", "-sha256", "-sign", str(key)], input=manifest)
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED) as package:
        package.writestr("manifest.json", manifest)
        package.writestr("manifest.sig", signature)
        package.writestr("program.html", template)
    print(output, output.stat().st_size)


def write_single_windows_installer(output, archive):
    bootstrap = (ROOT / "windows" / "Upgrade-Single.ps1").read_text(encoding="utf-8")
    encoded = base64.b64encode(bootstrap.encode("utf-16le")).decode("ascii")
    header = "\r\n".join((
        "@echo off",
        "setlocal DisableDelayedExpansion",
        'set "JUDU_UPGRADE_SELF=%~f0"',
        '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -ExecutionPolicy Bypass -STA -EncodedCommand ' + encoded,
        "exit /b %errorlevel%",
        ":JUDU_UPGRADE_PAYLOAD",
        "",
    )).encode("ascii")
    if max(map(len, header.splitlines())) >= 8000:
        raise ValueError("The Windows launcher line exceeds the command processor limit")
    output.parent.mkdir(parents=True, exist_ok=True)
    with archive.open("rb") as source, output.open("wb") as destination:
        destination.write(header)
        base64.encode(source, destination)
    print(output, output.stat().st_size)


def build_release(output, platform, key=None):
    output.mkdir(parents=True, exist_ok=True)
    template = windows_program_page().encode("utf-8")
    (output / "program.html").write_bytes(template)
    build_offline(output / "JuDu-Offline.zip")
    if platform == "offline":
        return
    version = reader_version((ROOT / HTML).read_text(encoding="utf-8"))
    build_windows_program_update(output / "judu-windows-program.zip", key, template, version)
    assets = {name: (ROOT / name).read_bytes() for name in OFFLINE_RESOURCES}
    assets["打开句读.html"] = inline_page(ROOT, HTML).encode("utf-8")
    assets["真题导入说明.md"] = assets["导入说明.md"]
    assets["真题导入示例.json"] = assets["示例导入.json"]
    if platform in ("windows", "all"):
        with TemporaryDirectory(prefix="judu-windows-") as folder:
            archive = Path(folder) / "starter.zip"
            with ZipFile(archive, "w", ZIP_DEFLATED) as package:
                write_windows_launcher(package)
                package.writestr("starter.txt", "Public edition")
                package.writestr("program.html", template)
                for name, content in assets.items():
                    package.writestr(f"files/{name}", content)
            write_single_windows_installer(output / "JuDu-Windows.cmd", archive)
    if platform in ("macos", "all"):
        from macos.build_public_app import build_mac_app

        build_mac_app(output / "JuDu-macOS.dmg", {**assets, "program-template.html": template}, key, version)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--platform", choices=("offline", "windows", "macos", "all"), default="offline")
    parser.add_argument("--update-signing-key", type=Path)
    args = parser.parse_args()
    build_release(args.output, args.platform, args.update_signing_key)
