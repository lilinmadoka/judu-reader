"""Stage browser-only dependencies in the scratch directory; never commit models."""
import json
import random
from pathlib import Path
import shutil
import sys

from safetensors.torch import load_file

work = Path(sys.argv[1])
dest = work / "browser-assets"
dest.mkdir(exist_ok=True)
project = Path(__file__).resolve().parent
model = work / "models/ettin17"
for name in ["tokenizer.json", "tokenizer_config.json", "onnx/model_qint8_arm64.onnx"]:
    shutil.copy2(model/name, dest/Path(name).name)
ort = dest/"ort"
ort.mkdir(exist_ok=True)
for name in ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]:
    shutil.copy2(project/"node_modules/onnxruntime-web/dist"/name, ort/name)
dense = load_file(model/"2_Dense/model.safetensors")
norm = load_file(model/"3_LayerNorm/model.safetensors")
score = load_file(model/"4_Dense/model.safetensors")
payload = dict(dense=dense["linear.weight"].float().flatten().tolist(),normWeight=norm["norm.weight"].float().tolist(),
           normBias=norm["norm.bias"].float().tolist(),scoreWeight=score["linear.weight"].float().flatten().tolist(),
           scoreBias=float(score["linear.bias"].float()[0]))
(dest/"head.json").write_text(json.dumps(payload,separators=(",",":")),encoding="utf-8")

keys = ["issue-1","issue-4","crane-4","leaves-4","record-1","figure-out-1","draft-4","names-1"]
rows = {row["id"]:row for row in json.loads((work/"predictions.json").read_text())}
demo = []
for key in keys:
    row = rows[key]
    fields = {k:row[k] for k in ("id","sentence","spans","marked","legacy")}
    choices = [{"id":s["id"],"gloss":s["gloss"]} for s in row["candidates"]]
    random.Random(key).shuffle(choices)
    demo.append(dict(fields,candidates=choices))
(dest/"demo.json").write_text(json.dumps(demo,ensure_ascii=False),encoding="utf-8")
