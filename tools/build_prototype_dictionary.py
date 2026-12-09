"""Extract the reader's offline vocabulary from the pinned ECDICT CSV.

Rebuild with: python3 build_prototype_dictionary.py /path/to/ecdict.csv
Source: https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a
The generated data is distributed with ECDICT-LICENSE.txt.
"""

import csv
import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
WORD = re.compile(r"[^\W\d_]+(?:['’-][^\W\d_]+)*|\d+(?:[^\W\d_]+)?")
HAN = re.compile(r"[\u3400-\u9fff]")
POS = {
    "n": "名词", "v": "动词", "vi": "不及物动词", "vt": "及物动词",
    "a": "形容词", "adj": "形容词", "ad": "副词", "adv": "副词",
    "prep": "介词", "conj": "连词", "pron": "代词", "aux": "助动词",
    "num": "数词", "int": "感叹词", "interj": "感叹词", "art": "冠词",
    "abbr": "缩写", "pl": "复数", "s": "形容词", "r": "副词",
}
INFLECTION = {
    "p": "过去式", "d": "过去分词", "i": "现在分词",
    "3": "第三人称单数", "s": "复数", "r": "比较级", "t": "最高级",
}
CATEGORIES = {"n": "名", "v": "动", "j": "形", "r": "副"}
MAX_RANK = 30000
MAX_PHRASE_WORDS = 5


def normalize(text):
    return " ".join(text.lower().replace("’", "'").split())


def reading_source():
    data = (WEB / "prototype-library-data.js").read_text(encoding="utf-8")
    papers = json.loads(data.removeprefix("const BUILTIN_PAPERS = ").removesuffix(";\n"))
    html = (WEB / "index.html").read_text(encoding="utf-8")
    sample = json.loads(re.search(r'<script type="application/json" id="material">(.*?)</script>', html, re.S)[1])
    for paper in papers:
        for section in paper["sections"].values():
            if section.get("embeddedSample"):
                section = sample
            for sentence in section["sentences"]:
                yield sentence.get("displayEn") or sentence["en"]


def collect_lookups():
    words, phrases = set(), set()
    for line in reading_source():
        # Keep a barrier where the original question has a blank.
        tokens = list(WORD.finditer(re.sub(r"___\d+___", " □ ", line)))
        for index, start in enumerate(tokens):
            words.add(normalize(start[0]))
            for offset in range(index + 1, min(index + MAX_PHRASE_WORDS, len(tokens))):
                previous, end = tokens[offset - 1:offset + 1]
                gap = previous.string[previous.end():end.start()]
                if not gap.isspace():
                    break
                phrases.add(normalize(start.string[start.start():end.end()]))
    return words, phrases


def lines(text):
    return text.replace("\\r\\n", "\n").replace("\\n", "\n").splitlines()


def sense_lines(text):
    general, specialist = [], []
    for line in lines(text):
        line = line.strip(" \t;；")
        if not HAN.search(line) or line.startswith("[网络]"):
            continue
        if re.fullmatch(r"[A-Za-z -]+\s*的(?:过去式|过去分词|现在分词|第三人称单数|复数)(?:和过去分词)?[。.]?", line):
            continue
        match = re.match(r"^([A-Za-z]+)\.\s*", line)
        pos = POS.get(match[1].lower(), "") if match else ""
        if pos:
            line = line[match.end():]
        group = specialist if line.startswith(("[", "【", "<")) else general
        meaning = line.strip()[:300]
        if meaning and [pos, meaning] not in group:
            group.append([pos, meaning])
    return (general or specialist)[:6]


def english_definitions(text):
    definitions = []
    for line in lines(text):
        line = line.strip()
        match = re.match(r"^([nvasr])\.?\s+(.+)", line)
        if match:
            pos = POS[match[1]]
            definition = match[2].split('; "', 1)[0].strip()
            if 4 <= len(definition) <= 180:
                definitions.append([pos, definition])
    # English and Chinese sources use different sense orders.
    return definitions[:4]


def store_entry(output, key, row, priority=False):
    senses = sense_lines(row["translation"])
    if senses:
        phonetic = row["phonetic"].strip()
        definition = english_definitions(row["definition"]) if priority else []
        output[key] = [phonetic, senses, definition]


def ranks(row):
    return [int(row[field]) for field in ("frq", "bnc") if row[field].isdigit() and int(row[field]) > 0]


def exchange(row):
    return dict(part.split(":", 1) for part in row["exchange"].split("/") if ":" in part)


def row_stream(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


def write_exam_vocabulary(levels):
    declarations = []
    for level, words in levels.items():
        vocabulary = json.dumps(sorted(words), ensure_ascii=False, separators=(",",":"))
        declarations.append(f"const {level.upper()}_WORDS = new Set({vocabulary});")
    (WEB / "prototype-cet4-data.js").write_text(
        "// ECDICT cet4 and cet6 tags, MIT. See ECDICT-LICENSE.txt.\n"
        + "\n".join(declarations) + "\n", encoding="utf-8"
    )


def build(path):
    words, phrases = collect_lookups()
    entries, forms, capitals, reverse = {}, {}, {}, {}
    levels = {"cet4": set(), "cet6": set()}
    for row in row_stream(path):
        spelling = row["word"]
        if not spelling:
            continue
        key = normalize(spelling)
        changes = exchange(row)
        course = set(row["tag"].split())
        for level in course & levels.keys():
            levels[level].add(key)
        ranked = any(rank <= MAX_RANK for rank in ranks(row))
        if " " in key:
            if key in phrases or (ranked or "cet4" in course) and len(key.split()) <= MAX_PHRASE_WORDS:
                store_entry(entries,key,row,key in phrases)
            continue
        if spelling.isascii() and spelling.isupper() and 2 <= len(spelling) <= 8:
            store_entry(capitals,spelling,row,key in words)
            if not ranked and not course:
                continue
        if key not in words and not ranked and "cet4" not in course:
            continue
        if not WORD.fullmatch(key) or not key[0].isalpha():
            continue
        if key not in entries or spelling == key:
            store_entry(entries,key,row,key in words)
        lemma = normalize(changes.get("0", ""))
        if lemma and lemma != key and changes.get("1"):
            reverse[key] = (lemma,changes["1"])
        for kind, item in changes.items():
            variant = normalize(item)
            if kind in INFLECTION and WORD.fullmatch(variant) and variant != key:
                forms.setdefault(variant,{}).setdefault(key,set()).add(kind)

    missing_roots = {root for root, _ in reverse.values()} - entries.keys()
    if missing_roots:
        for row in row_stream(path):
            key = normalize(row["word"])
            if key in missing_roots:
                store_entry(entries,key,row,key in words)

    variants = {}
    for key in forms.keys() | reverse.keys():
        bases = forms.get(key,{})
        if key in reverse:
            root, kinds = reverse[key]
            bases.setdefault(root,set()).update(kinds)
        valid = [root for root in bases if root in entries]
        preferred = reverse.get(key, ("", ""))[0]
        valid.sort(key=lambda root: (root != preferred, root))
        if valid:
            variants[key] = [
                [root, " / ".join(label for code,label in INFLECTION.items() if code in bases[root])]
                for root in valid[:3]
            ]
    payload = {"entries":entries,"variants":variants,"capitals":capitals}
    coverage = (words & entries.keys()) | (words & variants.keys())
    print(f"{len(entries):,} entries, {len(variants):,} inflections, {len(capitals):,} uppercase entries")
    print(f"{len(coverage):,}/{len(words):,} original token types match ECDICT before other local sources")
    print(f"{sum(' ' in form for form in entries):,} multiword entries")
    data = json.dumps(payload,ensure_ascii=False,separators=(",",":"),sort_keys=True)
    write_exam_vocabulary(levels)
    (WEB / "prototype-dictionary-data.js").write_text(
        "// ECDICT, MIT. See ECDICT-LICENSE.txt and build_prototype_dictionary.py.\n"
        "const OFFLINE_DICTIONARY = " + data + ";\n", encoding="utf-8",
    )


if __name__ == "__main__":
    build(Path(sys.argv[1]))
