import assert from "node:assert/strict";
import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {createContext, runInContext} from "node:vm";
import {fileURLToPath} from "node:url";
import winkNLP from "wink-nlp";
import model from "wink-eng-lite-web-model";

const app = fileURLToPath(new URL("../../", import.meta.url));
const work = resolve(process.argv[2] || ".");
const read = name => JSON.parse(readFileSync(join(work, name), "utf8"));
const write = (name, data) => writeFileSync(join(work, name), JSON.stringify(data, null, 2) + "\n");
const now = () => performance.now();
const posMap = {NOUN: "n", VERB: "v", ADJ: "a", ADV: "r", PROPN: "PROPN"};
const unique = list => [...new Set(list.filter(Boolean))];
const normalize = text => text.normalize().toLowerCase().replaceAll("’", "'");
const cases = read("cases.json");
const source = name => readFileSync(join(app, name), "utf8");
const reader = source("prototype-reader.js");
const vm = createContext({});
const t0 = now();
const dataset = source("index.html").match(/<script type="application\/json" id="dictionary-data">([\s\S]*?)<\/script>/)[1];
for (const name of ["prototype-dictionary-data.js", "prototype-dictionary.js", "prototype-word-relations.js"]) {
  runInContext(source(name), vm, {filename: name});
}
runInContext(`
  const dictionary = ${dataset};
  const material = {id:"article_wsd:reading"};
  const customDictionary = new Map();
  const targetLanguage = target => target.language;
  const isEnglishLanguage = language => language.startsWith("en");
  ${reader.match(/^const norm = .*$/m)[0]}
  ${reader.match(/^const wordPattern = .*$/m)[0]}
  ${reader.match(/^const blankPattern = .*$/m)[0]}
  ${reader.slice(reader.indexOf("const readerSegmenters"), reader.indexOf("function renderText"))}
  ${reader.slice(reader.indexOf("function dictionaryEntry"), reader.indexOf("function findCompanion"))}
`, vm, {filename:"reader-lookup-extract.js"});
const existing = runInContext(`(text, sentence, spans, language) => {
  const words = tokensFor(sentence,language);
  const start = words.findIndex(word=>word.char===spans[0][0]);
  const target={text,language,sourceText:sentence,materialId:material.id,start,end:start + Number(/\\s/.test(text))};
  const first=dictionaryEntry(target);
  const form=norm(text);
  const heads=[first?.head,...(first?.variants || []).map(x=>x.head), ...((OFFLINE_DICTIONARY.variants[form] || []).map(([head])=>head))];
  const rule=targetLexeme(target);
  return {head:first?.head || "",first:first?.senses[0] || null,heads,
    rule:rule.includes("|") ? rule : "",
    ruleGloss:rule.includes("|") ? lexicalEntry(rule)?.zh : null,
    peek:peekDefinitions(first),baselineAligned:start>=0};
}`, vm);

const initializedECDICT = now()-t0;
const t1 = now();
const nlp = winkNLP(model);
const initializedWink = now()-t1;
function winkFor(sentence, spans) {
  const tokens = nlp.readDoc(sentence).tokens();
  const words = tokens.out(nlp.its.value), pos = tokens.out(nlp.its.pos), lemmas = tokens.out(nlp.its.lemma);
  let tail = 0;
  let failed = false;
  const points = words.map((word,index) => {
    const start = sentence.indexOf(word,tail);
    if (start < 0) { failed = true; return null; }
    tail = start + word.length;
    return {start, end:tail, word, pos:pos[index], lemma:normalize(lemmas[index])};
  }).filter(Boolean);
  const parts = spans.map(([s,e]) => points.filter(point=>point.start>=s && point.end<=e));
  const aligned = !failed && parts.every((xs,index)=>xs[0]?.start===spans[index][0] && xs.at(-1)?.end===spans[index][1]);
  const flat=parts.flat();
  return {aligned, tokens:flat, pos:aligned ? posMap[flat[0]?.pos] || flat[0]?.pos || "" : "",
    lemma:aligned ? flat.map(word=>word.lemma).join(" ") : "", words:points.map(point=>point.lemma)};
}
function markedSentence(row) {
  let cursor=0, value="";
  for (const [start,end] of row.spans) {
    value+=row.sentence.slice(cursor,start)+"*"+row.sentence.slice(start,end)+"*";
    cursor=end;
  }
  return value + row.sentence.slice(cursor);
}
function inputs(row) {
  const surface=row.spans.map(([start,end])=>row.sentence.slice(start,end)).join(" ");
  const t=now();
  const legacy=existing(surface,row.sentence,row.spans,row.language);
  const legacyMs=now()-t;
  const u=now();
  const wink=row.language==="en" ? winkFor(row.sentence,row.spans) : {aligned:false, lemma:"", pos:"", words:[]};
  const winkMs=now()-u;
  return {...row, surface, legacy, wink, legacyMs, winkMs,
    keys:unique([normalize(surface),...legacy.heads.map(x=>x ? normalize(x):""),wink.lemma]),
    marked:markedSentence(row)};
}
const inputsList=cases.map(inputs);
if (process.argv.includes("--forms")) {
  write("lookup-forms.json",unique(inputsList.flatMap(row=>row.keys)).sort());
  process.exit(0);
}

const {senses,alignment}=read("inventory.json");
const gold=read("gold.json");
const stop = new Set("a an the of in on or and but to for as at by with into up down off above that this these those it its i we our she her he his they their is are were was be been have had has do does did how who which what when all can may could would without very own another some something one someone used use".split(" "));
const simplify = token => token.length>=6 && token.endsWith("ing") ? token.slice(0,-3) :
  token.length>=5 && token.endsWith("ed") ? token.slice(0,-2) :
  token.length>=4 && token.endsWith("s") && !token.endsWith("ss") ? token.slice(0,-1) : token;
const terms = text => (normalize(text).match(/[a-z]+/g) || []).filter(t=>!stop.has(t)).map(simplify);
function articlePos(value) {
  if (/助动词|动词/.test(value)) return "v";
  if (/名词/.test(value)) return "n";
  if (/形容词/.test(value)) return "a";
  if (/副词/.test(value)) return "r";
  return "";
}
function rank(row) {
  const start=now();
  const candidates=[];
  const ids=new Set();
  if (row.language==="en") for (const key of row.keys) {
    for (const sense of senses[key] || []) {
      if (ids.has(sense.id)) continue;
      ids.add(sense.id);
      candidates.push(sense);
    }
  }
  const oldHead=normalize(row.legacy.head);
  const oldPOS=articlePos(row.legacy.first?.[0] || "");
  const preferred=(a,b,key,pos)=>{
    return Number(b.lemma===key)-Number(a.lemma===key) || Number(b.pos===pos)-Number(a.pos===pos);
  };
  const simple=[...candidates].sort((a,b)=>preferred(a,b,oldHead,oldPOS));
  const filtered=[...simple].sort((a,b)=>preferred(a,b,row.wink.lemma,row.wink.pos));
  const context=new Set(terms(row.wink.words.join(" ")));
  for(const word of terms(row.surface+" "+row.keys.join(" "))) context.delete(word);
  const documents=filtered.map(sense=>new Set(terms(sense.gloss+" "+sense.examples.join(" "))));
  const df = new Map();
  for (const doc of documents) for (const word of doc) df.set(word,(df.get(word)||0)+1);
  const scores=filtered.map((sense,index)=>{
    const hits=[...documents[index]].filter(word=>context.has(word));
    const lexical=hits.reduce((n,word)=>n+Math.log(1+(filtered.length-(df.get(word)||0)+.5)/((df.get(word)||0)+.5)),0);
    const score=lexical + .45*Number(sense.lemma===row.wink.lemma)+.45*Number(sense.pos===row.wink.pos);
    return {id:sense.id,score,lexical,hits};
  }).sort((a,b)=>b.score-a.score);
  const confidence={overlap:scores[0]?.lexical||0, margin:scores.length>1 ? scores[0].score-scores[1].score : 0};
  return {...row,candidates:filtered, sorted:{dictionary:simple.map(x=>x.id),posLemma:filtered.map(x=>x.id),
    gloss:scores.map(x=>x.id)}, confidence, evidenceHits:scores[0]?.hits || [], rankMs:now()-start};
}
const ranked=inputsList.map(rank);
const thresholds=[
  {overlap:0,margin:0},{overlap:.25,margin:.20},{overlap:.45,margin:.35},
  {overlap:.8,margin:.5},{overlap:1.2,margin:.75},{overlap:1.6,margin:1},
  {overlap:2,margin:1.4},{overlap:2.5,margin:2},
];
const accepts = (row,threshold) => row.wink.aligned && row.candidates[0] && Boolean(threshold) &&
  row.confidence.overlap>=threshold.overlap && row.confidence.margin>=threshold.margin;
const check = (row,id) => (gold[row.label].accepted || []).includes(id);
const wilson=(n,k)=>{
  if(!n) return null;
  const z=1.96, p=k/n, d=1+z*z/n, m=(p+z*z/(2*n))/d;
  const r=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
  return [Math.max(0,m-r),Math.min(1,m+r)];
};
const stats=(n,k)=>({n,k,rate:n?k/n:null,ci95:wilson(n,k)});
const score=(rows,test)=>stats(rows.length,rows.filter(test).length);
function curve(rows){
  return thresholds.map(threshold=>{
    const kept=rows.filter(row=>accepts(row,threshold));
    return {threshold,coverage:stats(rows.length,kept.length),precision:score(kept,row=>check(row,row.sorted.gloss[0]))};
  });
}
const train=ranked.filter(row=>row.split==="calibration" && gold[row.label].definition);
const final=ranked.filter(row=>row.split==="test");
const calibrationCurve=curve(train);
const selected=calibrationCurve.filter(p=>p.precision.n>=10 && p.precision.rate>=.95)
  .sort((a,b)=>b.coverage.k-a.coverage.k)[0]?.threshold || null;
const q=(values,quantile)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*quantile)-1];
const latency=(rows,key)=>({n:rows.length,p50:q(rows.map(row=>row[key]),.5),p95:q(rows.map(row=>row[key]),.95)});
const exactRows=final.filter(row=>gold[row.label].definition);
const mapped=exactRows.filter(row=>gold[row.label].accepted.length);
const top1=(rows,key)=>score(rows,row=>check(row,row.sorted[key][0]));
const reportRows=group=>{
  const m=group.filter(row=>gold[row.label].accepted?.length);
  const hit=score(m,row=>row.candidates.some(c=>check(row,c.id)));
  return {n:group.length,mapped:m.length, candidateRecall:hit, dictionary:top1(m,"dictionary"),posLemma:top1(m,"posLemma"),gloss:top1(m,"gloss")};
};
const groups=Object.fromEntries(unique(final.map(row=>row.category)).map(category=>[
  category,reportRows(final.filter(row=>row.category===category)),
]));
const lexChinese=(row)=>{
  const meaning=row.legacy.first?.[1] || "";
  return gold[row.label].keyword!=="?" && meaning.includes(gold[row.label].keyword);
};
const nativeVocab=JSON.parse(source("prototype-dictionary-data.js").split("const OFFLINE_DICTIONARY = ",2)[1].trim().slice(0,-1));
const result={
  cases:cases.length, calibration:train.length, final:final.length, mapped:mapped.length, determinable:exactRows.length,
  thresholdPolicy:{minimumCalibrationAnswers:10,minimumCalibrationObservedPrecision:.95,selected},
  seed:{bySplit:Object.fromEntries(["calibration","test"].map(split=>[split,cases.filter(row=>row.split===split).length])),
    byCategory:Object.fromEntries(unique(cases.map(row=>row.category)).map(k=>[k,cases.filter(row=>row.category===k).length]))},
  posLemma:{
    ecdictLemma:score(exactRows,row=>normalize(row.legacy.head)===gold[row.label].lemma),
    ecdictPOS:score(exactRows,row=>articlePos(row.legacy.first?.[0] || "")===gold[row.label].pos),
    winkLemma:score(exactRows,row=>row.wink.lemma===gold[row.label].lemma),
    winkPOS:score(exactRows,row=>row.wink.pos===gold[row.label].pos),
    winkAligned:score(final.filter(row=>row.language==="en"),row=>row.wink.aligned),
    ecdictRuleFired:final.filter(row=>row.legacy.rule).length,
  },
  mappedComparison:{...reportRows(mapped), top3:Object.fromEntries(["dictionary","posLemma","gloss"].map(key=>[
    key,score(mapped,row=>row.sorted[key].slice(0,3).some(id=>check(row,id))),
  ]))},
  endToEnd:{dictionary:top1(exactRows,"dictionary"),posLemma:top1(exactRows,"posLemma"),gloss:top1(exactRows,"gloss")},
  englishCandidateAlignment:{
    available:score(mapped,row=>row.candidates.some(sense=>check(row,sense.id) && alignment[sense.synset]?.terms.length)),
    top1HasChinese:score(mapped,row=>Boolean(alignment[row.candidates.find(x=>x.id===row.sorted.gloss[0])?.synset]?.terms.length)),
    distinctChineseCandidates:new Set(mapped.flatMap(row=>row.candidates.map(x=>x.synset).filter(syn=>alignment[syn]?.terms.length))).size,
  },
  chineseProxy:{ecdictFirst:score(exactRows,lexChinese),
    linkedGlossFirstTermCoverage:score(mapped,row=>Boolean(alignment[row.candidates.find(x=>x.id===row.sorted.gloss[0])?.synset]?.terms[0])),
    linkedGlossFirstTermStringMatch:score(mapped,row=>{
      const term=alignment[row.candidates.find(x=>x.id===row.sorted.gloss[0])?.synset]?.terms[0] || "";
      return Boolean(term && term.includes(gold[row.label].keyword));
    })},
  groups, calibrationCurve, finalCurve:curve(mapped),
  policy: {coverage:score(final,row=>accepts(row,selected)),
    accuracy:score(final.filter(row=>accepts(row,selected)),row=>check(row,row.sorted.gloss[0])),
    rejectExpected:score(final.filter(row=>["unknown","names","french","chinese","ambiguity"].includes(row.family)),
      row=>!accepts(row,selected))},
  latencyMs:{ecdictColdVM:initializedECDICT,winkInit:initializedWink,first:{
    dictionary:inputsList[0].legacyMs,wink:inputsList[0].winkMs,ranking:ranked[0].rankMs},
    hotBaseline:latency(final,"legacyMs"),hotWink:latency(final.filter(row=>row.language==="en"),"winkMs"),
    hotRank:latency(final,"rankMs")},
  runtime:{platform:process.platform,arch:process.arch,node:process.version,heapUsedBytes:process.memoryUsage().heapUsed,rssBytes:process.memoryUsage().rss},
  datasetCoverage:{ecdictEntries:Object.keys(nativeVocab.entries).length,winkBytes:readdirSync(new URL("./node_modules/wink-eng-lite-web-model/dist/",import.meta.url)).filter(name=>name.endsWith(".js")).reduce((sum,name)=>sum+readFileSync(new URL("./node_modules/wink-eng-lite-web-model/dist/"+name,import.meta.url)).length,0)},
};
write("benchmark.json",result);
const compact = ranked.map(row=>{
  const {sentence,spans,id,family,language,category,split,marked,candidates,sorted,wink,legacy,confidence,evidenceHits,label, surface}=row;
  return {sentence,spans,id,family,language,category,split,marked,candidates,sorted,wink:{lemma:wink.lemma,pos:wink.pos,aligned:wink.aligned},
    legacy,confidence,evidenceHits,label,surface,gold:gold[label],accepted:accepts(row,selected)};
});
write("predictions.json",compact);
write("model-input.json", compact.map(({id,split,marked,candidates,category})=>({
  id,split,marked,category,candidates:candidates.map(({id,gloss})=>({id,gloss})),
})));
assert.ok(result.cases >= 200);
assert.equal(result.final+result.calibration,result.cases);
console.log(JSON.stringify({examples:result.cases, final:result.final, mapped:result.mapped,
  threshold:selected, top1:result.endToEnd, runtime:result.runtime},null,2));
