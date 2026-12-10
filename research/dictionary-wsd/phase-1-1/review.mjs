import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {alternateHeads, lexicon} from "./knowledge.mjs";
import {naturalCases, edgeCases} from "./fixtures.mjs";

const [scratch,out] = process.argv.slice(2);
const read = file => JSON.parse(readFileSync(file,"utf8"));
const hash = value => createHash("sha256").update(value).digest("hex");
const write = (name,data) => writeFileSync(join(out,name),JSON.stringify(data,null,2)+"\n");
const prior=read(new URL("../results/cases.json",import.meta.url));
const pending=read(join(scratch,"predictions.json"));
const labels=read(join(scratch,"gold.json"));
const inventory=read(join(scratch,"inventory.json"));
const naturalInventory=read(join(scratch,"natural-inventory.json"));
const byId=new Map(pending.map(row=>[row.id,row]));
const sensesById=new Map(Object.values(inventory.senses).flat().map(sense=>[sense.id,sense]));
const candidates = rows => [...new Map(rows.map(sense=>[sense.id,sense])).values()]
  .sort((a,b)=>a.id.localeCompare(b.id))
  .map(({id,gloss,lemma,pos,synset,ili})=>({id,gloss,lemma,pos,synset,ili,
    ...(inventory.alignment[synset]?.terms?.length ? {cow:{id:inventory.alignment[synset].synset,
      terms:inventory.alignment[synset].terms,state:"candidate"}} : {})}));
const choose = row => {
  const first=row.neural.specialized[0], second=row.neural.specialized[1];
  return first&&second&&row.goldIds.length&&!row.goldIds.includes(first[0])&&first[1]-second[1]>=3;
};
const rare=new Set(["ambiguous","discontinuous","long","negation","non-english","oov","phrase","proper","repeated"]);
const wanted=new Set(prior.filter(row=>rare.has(row.category) || choose(row) ||
  /^jam-[45]$|^given-[45]$|^(draft|issue|leaves|crane|found|bank|record|run)-[14]$/.test(row.id)).map(row=>row.id));
const blocks=Map.groupBy(prior.filter(row=>!wanted.has(row.id)),row=>row.category);
for (const rows of blocks.values()) rows.sort((a,b)=>hash(a.id).localeCompare(hash(b.id)));
while (wanted.size<88) {
  for (const rows of blocks.values()) if (rows.length&&wanted.size<88) wanted.add(rows.shift().id);
}
const review = () => ({state:"pending",reviewer:"",acceptableSenseIds:[],learnerGloss:"",rationale:"",
  candidateMissing:null,insufficientContext:null});
const origin = {dataset:"Phase 1 original examples",license:"repository license",sourceState:"AI initial annotation"};
const audit=[...wanted].map(id=>{
  const row=byId.get(id), gold=labels[row.label];
  return {id,source:row.sentence,spans:row.spans,language:row.language,family:row.family,
    group:row.category,split:"phase1-review-only",draftLearnerGloss:gold.gloss,evidence:row.evidence,
    provenance:origin,candidates:candidates(row.candidates),review:review()};
});
const sentinel=edgeCases.find(row=>row.id==="edge-24");
audit.push({id:sentinel.id, source:sentinel.source,spans:sentinel.spans,language:"en",family:"record",
  group:"repeated",split:"edge-review-only", draftLearnerGloss:"记录（动作）",evidence:"To __ the payment",
  provenance:origin,candidates:candidates(inventory.senses.record),review:review()});
for (const row of naturalCases) {
  audit.push({id:row.id,source:row.source,spans:row.spans,language:"en",family:row.family,
    group:"natural",split:row.split,draftLearnerGloss:row.learner,evidence:"Read the cited passage around the target",
    provenance:{author:row.provenance[0],work:row.provenance[1],url:row.provenance[2],
      originalPublication:row.book==="alice"?1865:1891,license:"underlying public-domain text"},
    candidates:candidates(naturalInventory[row.family]||[]),review:review()});
}
audit.sort((a,b)=>hash(a.id).localeCompare(hash(b.id)));
assert.equal(audit.length,97);
assert.equal(new Set(audit.map(row=>row.id)).size,audit.length);
assert(audit.every(row=>row.review.state==="pending" && !row.review.reviewer));
for (const id of ["jam-4","jam-5","given-4","given-5","draft-1","record-1","edge-24"])
  assert(audit.some(row=>row.id===id),id);
write("human-review.json",audit);
const escapeCell = cell => '"' + String(cell??"").replace(/"/g,'""') + '"';
const header=["id","split","source","spansUTF16","draftLearnerGloss","sourceURL","OEWN IDs and English glosses",
  "reviewState","reviewer","acceptedSenseIDs","reviewedChinese","candidateMissing","insufficientContext","rationale"];
const cells=audit.map(row=>[row.id,row.split,row.source,JSON.stringify(row.spans),row.draftLearnerGloss,row.provenance.url,
  row.candidates.map(c=>c.id+" · "+c.gloss).join("\n"),row.review.state,"","","","","",""]);
writeFileSync(join(out,"human-review.csv"),[header,...cells].map(row=>row.map(escapeCell).join(",")).join("\n")+"\n");
const started=performance.now();
const entries=Object.fromEntries(Object.entries(lexicon).map(([head,value])=>[head,{...value,
  core:value.core.map(([pos,zh,ids,example])=>({pos,zh,example,state:ids.length?"candidate":"unmapped",
    sources:ids.map(id=>{
      assert(sensesById.has(id),id);
      return candidates([sensesById.get(id)])[0];
    })})),
}]));
const pack={version:1, sources:{en:"OEWN 2025",zh:"COW 1.1",base:"JuDu v0.14.8 / ECDICT"}, entries, alternateHeads};
const target=join(out,"knowledge-preview.json");
writeFileSync(target,JSON.stringify(pack)+"\n");
write("review-summary.json",{rows:audit.length, pending:audit.length, reviewed:0,
  bySplit:Object.fromEntries([...Map.groupBy(audit,x=>x.split)].map(([key,v])=>[key,v.length])),
  byCategory:Object.fromEntries([...Map.groupBy(audit,x=>x.group)].map(([key,v])=>[key,v.length])),
  highMarginDisagreementsSampled:prior.filter(row=>wanted.has(row.id)&&choose(row)).length,
  caseStatus:{draft1:"old annotation points to sketch; written-work version is a plausible correction awaiting review"},
  perFamilyReviewedScores:null, metricsNotAvailable:["English candidate recall against verified judgments","WSD ranking on new partitions","Chinese learner gloss quality"],
  pack:{bytes:Buffer.byteLength(JSON.stringify(pack)+"\n"),buildMs:performance.now()-started,heads:Object.keys(entries).length,
    senses:Object.values(entries).flatMap(row=>row.core).length,
    unmapped:Object.values(entries).flatMap(row=>row.core).filter(row=>row.state==="unmapped").length}});
