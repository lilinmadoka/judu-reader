import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import assert from "node:assert/strict";
import {naturalCases} from "./fixtures.mjs";

const folder=process.argv[2];
const flat=text=>text.replace(/\s+/gu," ").trim();
const files={alice:"https://www.gutenberg.org/cache/epub/11/pg11.txt",
  dorian:"https://www.gutenberg.org/cache/epub/174/pg174.txt"};
const results=[];
for(const [key,cases] of Map.groupBy(naturalCases,row=>row.book)) {
  const raw=readFileSync(join(folder,key+".txt"));
  const source=flat(raw.toString("utf8"));
  assert(new Set(cases.map(row=>row.split)).size===1);
  assert(cases.every(row=>source.includes(flat(row.source))), key);
  results.push({source:files[key],bytes:raw.byteLength, sha256:createHash("sha256").update(raw).digest("hex"),
    verifiedCases:cases.map(row=>row.id),split:cases[0].split});
}
const calibration=new Set(naturalCases.filter(row=>row.split==="calibration").map(row=>row.family));
assert(!naturalCases.some(row=>row.split==="heldout"&&calibration.has(row.family)));
console.log(JSON.stringify({normalization:"Whitespace collapsed only. UTF-16 offsets refer to each stored excerpt.",results},null,2));
