"""Build local benchmark fixtures and inspect versioned WN-LMF resources."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import re
import tarfile
import time
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
HASHES = {
    "oewn": "9ca6d1dcb75f822fdd66617f7d9da48142ace38dd544d6ad5e2feca1674ad3fe",
    "cow": "93e9357dda50a38ce626904c2229479afa177df74d9c504aebfeba06ff2f241e",
}


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def units(text):
    return len(text.encode("utf-16-le")) // 2


def seed():
    result = []
    families = {}
    labels = {}
    for line in (HERE / "seed.txt").read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        if line.startswith(":: "):
            split, family, category = line[3:].split()
            assert families.setdefault(family, split) == split
            index = 0
        elif line.startswith("@ "):
            name, pos, lemma, gloss, keyword, definition = line[2:].split("|", 5)
            label = family + "." + name
            labels[label] = dict(pos=pos, lemma=lemma, gloss=gloss, keyword=keyword, definition=definition)
        else:
            original, evidence = line.split("\t")
            spans = []
            def mark(match):
                consumed = original[:match.start()].replace("⟦", "").replace("⟧", "")
                start = units(consumed)
                spans.append([start, start + units(match[1])])
                return match[1]
            sentence = re.sub(r"⟦([^⟧]+)⟧", mark, original)
            assert spans and not any(x in sentence for x in "⟦⟧") and evidence
            language = {"chinese": "zh", "french": "fr"}.get(family, "en")
            index += 1
            result.append(dict(id=f"{family}-{index}", split=split, family=family, category=category,
                language=language, sentence=sentence, spans=spans, label=label, evidence=evidence,
                source="original", reviewStatus="ai_authored_not_human_verified"))
    assert len({row["id"] for row in result}) == len(result)
    return result, labels


def checked(path, name):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != HASHES[name]:
        raise ValueError(f"{name} archive SHA-256 mismatch")
    return len(data)


def adj(pos):
    return "a" if pos == "s" else pos


def index(oewn, cow):
    en = oewn.find("Lexicon")
    zh = cow.find("Lexicon")
    en_syn = {s.get("id"): s for s in en.findall("Synset")}
    zh_syn = {s.get("id"): s for s in zh.findall("Synset")}
    ili = lambda s: s.get("ili", "")
    def by_ili(synsets):
        groups = defaultdict(list)
        for key, row in synsets.items():
            if re.fullmatch(r"i\d+", ili(row)):
                groups[ili(row)].append(key)
        return groups
    en_ili = by_ili(en_syn)
    zh_ili = by_ili(zh_syn)
    translations = defaultdict(list)
    for row in zh.findall("LexicalEntry"):
        for sense in row.findall("Sense"):
            translations[sense.get("synset")].append(row.find("Lemma").get("writtenForm"))
    alignment = {}
    for key, row in zh_syn.items():
        code = ili(row)
        if len(en_ili[code]) == len(zh_ili[code]) == 1:
            alignment[en_ili[code][0]] = {
                "source": "cow:1.1", "synset": key, "ili": code,
                "terms": list(dict.fromkeys(translations[key])),
                "definitions": [d.text for d in row.findall("Definition") if d.get("language", "cmn-Hans").startswith(("cmn","zh")) and d.text],
            }
    stats = {
        "enSynsets": len(en_syn), "cowSynsets": len(zh_syn), "uniqueSharedILI": len(alignment),
        "matchedWithChineseTerms": sum(bool(row["terms"]) for row in alignment.values()),
        "cowWithChineseTerms": sum(bool(terms) for terms in translations.values()),
        "cowNoValidILI": sum(not re.fullmatch(r"i\d+", ili(row)) for row in zh_syn.values()),
        "cowValidButNoOEWN": sum(bool(re.fullmatch(r"i\d+", ili(row))) and not en_ili[ili(row)] for row in zh_syn.values()),
        "enDuplicateILI": sum(len(group)>1 for group in en_ili.values()),
        "cowDuplicateILI": sum(len(group)>1 for group in zh_ili.values()),
    }
    return en, en_syn, alignment, stats


def lexicon(en, synsets, terms):
    lookup = defaultdict(list)
    for entry in en.findall("LexicalEntry"):
        base = entry.find("Lemma")
        lemma = base.get("writtenForm").lower()
        forms = {lemma, *(x.get("writtenForm").lower() for x in entry.findall("Form"))}
        matches = forms & terms
        if not matches:
            continue
        for sense in entry.findall("Sense"):
            syn = synsets[sense.get("synset")]
            gloss = syn.findtext("Definition")
            if not gloss:
                continue
            item = dict(id=sense.get("id"), lemma=lemma, synset=sense.get("synset"), ili=syn.get("ili"),
                pos=adj(base.get("partOfSpeech")), gloss=gloss, examples=[x.text for x in syn.findall("Example") if x.text])
            for form in matches:
                lookup[form].append(item)
    return lookup


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scratch", type=Path)
    parser.add_argument("--seed-only", action="store_true")
    parser.add_argument("--allow-unmapped", action="store_true")
    args = parser.parse_args()
    work = args.scratch
    work.mkdir(parents=True, exist_ok=True)
    cases, labels = seed()
    dump(work / "cases.json", cases)
    if args.seed_only:
        return
    oewn_path = work / "resources/oewn.xml.gz"
    cow_path = work / "resources/cow.tar.xz"
    began = time.perf_counter()
    sources = {"oewn": checked(oewn_path,"oewn"), "cow": checked(cow_path,"cow")}
    with gzip.open(oewn_path, "rb") as handle:
        oewn = ET.parse(handle)
    with tarfile.open(cow_path, "r:xz") as tar:
        cow = ET.parse(tar.extractfile("cow/cow-1.1.xml"))
    en, synsets, aligned, stats = index(oewn, cow)
    terms = {label["lemma"] for label in labels.values() if label["lemma"] != "?"}
    terms.update(json.loads((work / "lookup-forms.json").read_text()))
    lookup = lexicon(en, synsets, terms)
    missing = []
    for name, label in labels.items():
        if not label["definition"]:
            continue
        pool = [row for row in lookup[label["lemma"]] if row["pos"] == label["pos"] and row["lemma"] == label["lemma"]]
        target = [row for row in pool if re.search(label["definition"],row["gloss"],re.I)]
        label["accepted"] = [row["id"] for row in target]
        if not target or len(target)>1:
            missing.append({"name":name,"matches":target,"candidates":[] if target else pool})
    used_synsets = {row["synset"] for rows in lookup.values() for row in rows}
    out = {"senses": dict(lookup), "alignment": {key:value for key,value in aligned.items() if key in used_synsets}}
    dump(work/"inventory.json",out)
    dump(work/"gold.json",labels)
    dump(work/"mapping-review.json",missing)
    stats.update(archiveBytes=sources,inventoryBytes=(work/"inventory.json").stat().st_size,
        seedCases=len(cases), unmatchedLabels=sum(not row["matches"] for row in missing),
        duplicatedGoldOptions=sum(len(row["matches"])>1 for row in missing), prepMs=(time.perf_counter()-began)*1000)
    dump(work/"resource-stats.json",stats)
    print(json.dumps(stats,ensure_ascii=False))
    if stats["unmatchedLabels"] and not args.allow_unmapped:
        raise SystemExit("At least one provisional OEWN mapping needs review. See mapping-review.json.")


if __name__ == "__main__":
    main()
