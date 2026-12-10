"""Package the production reader on the dictionary preview branch, without an updater."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile

from build_offline import OFFLINE_RESOURCES, ROOT, inline_page

OUT = ROOT / "dist/dictionary-preview"
TOOLS = ROOT / "tools/dictionary-preview"
SAMPLES = ROOT / "docs/research/dictionary-preview"


def worker(out):
    target = out / "lookup-worker.js"
    local = TOOLS / "node_modules/.bin/esbuild"
    if os.name=="nt":
        local = local.with_suffix(".cmd")
    subprocess.run([str(local), str(TOOLS / "lookup-worker.mjs"), "--bundle", "--target=safari17",
                    "--platform=browser", "--format=iife", f"--outfile={target}"], check=True)
    return target.read_text(encoding="utf-8")


def build(out, with_analysis):
    out.mkdir(parents=True, exist_ok=True)
    page = inline_page(ROOT, "index.html")
    marker = '<meta charset="utf-8">'
    if marker not in page:
        raise ValueError("Preview entry is missing its UTF-8 declaration")
    if with_analysis:
        payload = json.dumps(worker(out)).replace("<", "\\u003c")
        injected = f"globalThis.juduPreviewWorkerSource={payload};"
        page = page.replace(marker, marker+'<script>'+injected+'</script>', 1)
    # A standalone review build must never check or apply desktop releases.
    page = page.replace(marker, marker+'<meta name="judu-preview" content="dictionary">', 1)
    name = "打开句读词典预览.html" if not with_analysis else "打开句读词典预览（含辅助词形）.html"
    entry = out / name
    entry.write_text(page, encoding="utf-8")
    package = out / ("JuDu-Dictionary-Preview-Wink.zip" if with_analysis else "JuDu-Dictionary-Preview.zip")
    directions = (
        f"解压后打开「{name}」。这是一份独立预览，直接打开可阅读自带的原创材料。\n"
        "在资料库使用「导入资料」可试用同目录的英文和日语示例。\n"
        "导入自己的资料或旧备份之前，先在旧版导出并保留个人备份。预览在独立入口保存自己的数据。\n"
    )
    if with_analysis:
        directions += "包内含可选词位分析。用 Chrome 打开 HTML 后，在文件 URL 的末尾加 ?word-analysis=1，回车重载。\n"
    with ZipFile(package,"w",ZIP_DEFLATED) as archive:
        archive.write(entry,name)
        for file in OFFLINE_RESOURCES:
            archive.write(ROOT / file,file)
        for file in sorted(SAMPLES.glob("preview-*.json")):
            archive.write(file,file.name)
        if with_analysis:
            for path in [TOOLS / "node_modules/wink-nlp/LICENSE",TOOLS / "node_modules/wink-eng-lite-web-model/LICENSE"]:
                archive.write(path,path.parent.name+"-LICENSE.txt")
        archive.writestr("预览使用说明.txt",directions.encode("utf-8-sig"))
    with ZipFile(package) as zipped:
        if zipped.testzip() is not None:
            raise ValueError("Invalid preview ZIP")
    digest=sha256(package.read_bytes()).hexdigest()
    print(json.dumps({"archive":package.name,"bytes":package.stat().st_size,"entryBytes":entry.stat().st_size,"sha256":digest}))
    return package


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,default=OUT)
    parser.add_argument("--with-analysis",action="store_true",help="include the optional test Worker")
    flags=parser.parse_args()
    build(flags.out,flags.with_analysis)
