import assert from "node:assert/strict";
import {readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {align, alignTokens, atSpans, detectPhrases} from "./alignment.mjs";
import {edgeCases, phraseCases, naturalCases} from "./fixtures.mjs";

const [scratch, out] = process.argv.slice(2);
const read = file => JSON.parse(readFileSync(join(scratch,file),"utf8"));
const old = read("predictions.json");
const labels = read("gold.json");
const oldCases = old.map(row => ({
  id:row.id, kind:row.category, source:row.sentence, spans:row.spans, language:row.language,
  lemma:labels[row.label].definition ? labels[row.label].lemma : null,
  pos:{n:"NOUN",v:"VERB",a:"ADJ",r:"ADV"}[labels[row.label].pos] || null,
}));
const evaluate = row => {
  const alignment = align(row.source,row.language);
  if (alignment.aligned) {
    assert.equal(alignment.reconstructed, row.source);
    assert(alignment.segments.every(token => row.source.slice(token.start,token.end)===token.value));
  }
  const target = atSpans(row.source,row.spans,alignment);
  return {id:row.id,kind:row.kind,split:row.split,language:row.language,expectedLemma:row.lemma,
    expectedPOS:row.pos,reconstructed:alignment.aligned,aligned:target.aligned,reason:target.reason,
    lemma:target.lemma,pos:target.pos};
};
const statistic = (k,n) => {
  if (!n) return {k,n,rate:null,ci95:null};
  const z=1.96, p=k/n, d=1+z*z/n, m=(p+z*z/(2*n))/d, r=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
  return {k,n,rate:p,ci95:[Math.max(0,m-r),Math.min(1,m+r)]};
};
const score = (rows,test) => statistic(rows.filter(test).length,rows.length);
const groups = cases => ({
  exactSource:score(cases.filter(row=>row.language==="en"),row=>row.reconstructed),
  exactPosition:score(cases.filter(row=>row.language==="en"),row=>row.aligned),
  lemma:score(cases.filter(row=>row.expectedLemma),row=>row.lemma===row.expectedLemma),
  pos:score(cases.filter(row=>row.expectedPOS),row=>row.pos===row.expectedPOS || row.expectedPOS==="VERB"&&row.pos==="AUX"),
  nonEnglishFallback:score(cases.filter(row=>row.language!=="en"),row=>row.reason==="language"),
});
const oldRows = oldCases.map(evaluate), edges = edgeCases.map(evaluate), natural = naturalCases.map(evaluate);
for (const row of edgeCases.filter(row => row.language==="en")) {
  const a=align(row.source,row.language);
  assert(a.aligned, row.id);
}
const missingPunctuation = [{value:"one",gap:""},{value:"two",gap:" "}];
assert.equal(alignTokens("one, two",missingPunctuation).reason,"token-mismatch");
assert.equal(alignTokens("one …",missingPunctuation.slice(0,1)).reason,"lost-text");
assert.equal(atSpans("🙂 word",[[1,2]],align("🙂 word")).reason,"invalid-span");
assert.equal(atSpans("records",[[0,6]],align("records")).reason,"token-boundary");
assert.equal(oldRows.find(row=>row.id==="record-1").pos,"NOUN");
for (const position of edgeCases.filter(row=>["edge-24","edge-25"].includes(row.id))) {
  assert.equal(atSpans(position.source,position.spans,align(position.source)).tokens[0].start,position.spans[0][0]);
}

const phraseRows = phraseCases.map(row => {
  const alignment=align(row.source);
  const found=detectPhrases(alignment);
  const match=found.some(hit=>hit.lemma===row.lemma && JSON.stringify(hit.spans)===JSON.stringify(row.spans));
  return {...row,found,match,givenSpansAligned:row.lemma ? atSpans(row.source,row.spans,alignment).aligned : null};
});
const positive=phraseRows.filter(row=>row.lemma);
const negative=phraseRows.filter(row=>!row.lemma);
const correct=positive.filter(row=>row.match).length;
const predictions=phraseRows.reduce((sum,row)=>sum+row.found.length,0);
const output = {
  environment:{node:process.version,platform:process.platform,arch:process.arch},
  preservedPhase1Probe:groups(oldRows), edge:groups(edges),
  natural:Object.fromEntries(["calibration","heldout"].map(split=>[split,groups(natural.filter(row=>row.split===split))])),
  phrase:{strictRecall:statistic(correct,positive.length),strictPrecision:statistic(correct,predictions),
    targetSpansAligned:score(positive,row=>row.givenSpansAligned),negativeWithoutPrediction:score(negative,row=>!row.found.length)},
  negativeAssertions:4, cases:{phase1:oldRows,edge:edges,natural,phrase:phraseRows},
};
writeFileSync(join(out,"alignment.json"),JSON.stringify(output,null,2)+"\n");
console.log(JSON.stringify({...output,cases:undefined}));
