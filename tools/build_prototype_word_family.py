"""Extract lexical word-family links from Princeton WordNet 3.0.

Usage: python3 build_prototype_word_family.py /path/to/WNdb-3.0.tar.gz
Source: https://wordnetcode.princeton.edu/3.0/WNdb-3.0.tar.gz
Format: https://wordnet.princeton.edu/documentation/wndb5wn
"""

import json
import re
import sys
import tarfile
from collections import defaultdict
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
POS = {"n":"noun", "v":"verb", "a":"adj", "s":"adj", "r":"adv"}
RELEVANT_POINTERS = {"+", "\\", "!"}


def wordnet_rows(archive, name):
    member = next(file for file in archive.getmembers() if file.name.endswith("/data." + name))
    with archive.extractfile(member) as stream:
        for line in stream:
            if line[:1].isdigit():
                yield line.partition(b"|")[0].decode("ascii").split()


def load_word_families(archive, known):
    words_by_synset, links = {}, []
    for name in sorted(set(POS.values())):
        for row in wordnet_rows(archive,name):
            offset, _, category, count = row[:4]
            last_word = 4 + int(count,16)*2
            words = row[4:last_word:2]
            source = (category,offset)
            words_by_synset[source] = words
            pointer_end = last_word + 1 + int(row[last_word])*4
            for i in range(last_word + 1,pointer_end,4):
                symbol,where,target_category,indices = row[i:i+4]
                if symbol not in RELEVANT_POINTERS or "00" in (indices[:2],indices[2:]):
                    continue
                word = words[int(indices[:2],16)-1]
                if word in known:
                    links.append((word,symbol,target_category,where,int(indices[2:],16)-1))
    results = defaultdict(dict)
    for word,symbol,category,offset,index in links:
        # Pointers to adjective satellites may use 'a' or 's' for the same file.
        group = words_by_synset.get((category,offset))
        if group is None and category in ("a","s"):
            group = words_by_synset.get(("s" if category == "a" else "a",offset))
        if not group:
            continue
        related = group[index]
        if related in known and related != word and re.fullmatch("[a-z]+",related):
            # Antonyms are useful for validating a known negative prefix, not for listing as family.
            relation = {"!":"opposite","+":"derived","\\":"base"}[symbol]
            existing = results[word].get(related)
            if not existing or existing == "opposite":
                results[word][related] = relation
    return {word:sorted(related.items()) for word,related in results.items()}


def build(source):
    src = (WEB / "prototype-dictionary-data.js").read_text(encoding="utf-8")
    dictionary = json.loads(src.split("const OFFLINE_DICTIONARY = ",1)[1].removesuffix(";\n"))
    known = {word for word in dictionary["entries"] if re.fullmatch("[a-z]+",word)}
    with tarfile.open(source,"r:gz") as archive:
        families = load_word_families(archive,known)
    payload = json.dumps(families,separators=(",",":"),sort_keys=True)
    (WEB / "prototype-word-family.js").write_text(
        "// Princeton WordNet 3.0. See WORDNET-LICENSE.txt.\n"
        "const WORD_FAMILIES = " + payload + ";\n",encoding="utf-8",
    )
    print(len(families),"word forms with local family links")


if __name__ == "__main__":
    build(sys.argv[1])
