"""Build only the additional natural-reading index using Phase 1's locked archives."""
import json
import gzip
from pathlib import Path
import sys
from time import perf_counter
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from prepare import checked, lexicon

work = Path(sys.argv[1])
out = Path(sys.argv[2])
start = perf_counter()
asset = work / "resources/oewn.xml.gz"
checked(asset, "oewn")
with gzip.open(asset, "rb") as handle:
    en = ET.parse(handle).find("Lexicon")
synsets = {row.get("id"):row for row in en.findall("Synset")}
terms = {"bank","daisy-chain","rabbit-hole","passage","studio","easel","sitter","exhibit"}
index = lexicon(en, synsets, terms)
(out / "natural-inventory.json").write_text(json.dumps(index,ensure_ascii=False)+"\n")
print(f"Natural-reading index: {sum(map(len,index.values()))} senses, {(perf_counter()-start)*1000:.1f} ms")
