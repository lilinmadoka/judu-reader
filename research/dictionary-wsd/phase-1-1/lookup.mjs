import pack from "./results/knowledge-preview.json";
import {confirmedDemo} from "./knowledge.mjs";

export const standardPOS = {NOUN:"名词",VERB:"动词",ADJ:"形容词",ADV:"副词",PROPN:"专名",
  AUX:"助动词",ADP:"介词",PART:"小品词",PRON:"代词",DET:"限定词",PUNCT:"标点"};
export const normalized = text => text.normalize("NFC").toLowerCase().replace(/[‘’]/g,"'");
function normalizePOS(pos) {
  return Object.entries(standardPOS).find(([,label])=>label===pos)?.[0] ||
    (/短语/.test(pos) ? "PHRASE" : /动词/.test(pos) ? "VERB" : /名词|复数/.test(pos) ? "NOUN"
      : /形容词/.test(pos) ? "ADJ" : /副词/.test(pos) ? "ADV" : pos || "OTHER");
}
export const posLabel = pos => standardPOS[pos] || ({PHRASE:"短语",OTHER:"其他"})[pos] || pos;
export function deduct(senses) {
  const seen=new Set();
  return senses.filter(row=>{
    const key=[row.head,row.pos,row.zh.replace(/[\s,，;；、。.]/gu,"")].join("|");
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function short(zh) {
  return zh.split(/[，,；;]/u).slice(0,2).join("；").trim().slice(0,24) + (zh.length>24&&!/[;；,，]/u.test(zh)?"…":"");
}
export function lookup(surface, context=null) {
  const empty = {surface, occurrence:null, cardKey:null, sourceSentence:null, grammar:null,
    recommended:[], forms:[], entries:[], quick:[], version:pack.version};
  if(context && (context.permission==="question"||context.permission==="recall"))
    return {...empty,state:"protected"};
  if(context && !/^en(?:-|$)/i.test(context.language))
    return {...empty,state:"unsupported-language"};
  const form=normalized(surface);
  const headInfo=offlineEntry(surface,form);
  const indexed=Object.hasOwn(pack.alternateHeads,form) ? pack.alternateHeads[form] : [];
  const variants=headInfo?.variants||[];
  const heads=[...new Set([...indexed,headInfo?.head,...variants.map(row=>row.head)].filter(Boolean))];
  const entries=heads.map(head=>{
    const original=offlineEntry(head,normalized(head));
    const listedForms=Object.hasOwn(OFFLINE_DICTIONARY.variants,form) ? OFFLINE_DICTIONARY.variants[form] : [];
    const formType=listedForms.find(([base])=>base===head)?.[1] ||
      (form==="found"&&head==="find" ? "过去式／过去分词" : "");
    const raw = deduct((original?.senses || []).map(([pos,zh,ipa,example])=>({
      head,pos:normalizePOS(pos),originalPOS:pos,zh,example,source:"ECDICT",
    })));
    const learning=Object.hasOwn(pack.entries,head) ? pack.entries[head] : null;
    return {head,ipa:original?.ipa||"",formType,raw,definitions:original?.definitions||[],
      core:(learning?.core||[]).map(row=>({...row,head})),related:learning?.related||{}};
  });
  // Every lemma/POS group remains available. The short preview is a bounded projection only.
  const compact=deduct(entries.flatMap(row=>(row.core.length?row.core:row.raw)
    .map(sense=>({head:row.head,pos:sense.pos,zh:short(sense.zh)}))));
  const groups=[...new Map(compact.map((row,index)=>[[row.head,row.pos].join("|"),index])).keys()];
  const quick=groups.map(key=>compact.find(row=>[row.head,row.pos].join("|")===key)).slice(0,2);
  const occurrence=context ? Object.freeze({materialRevision:"research-fixture-v1",sentenceId:context.id,
    spans:context.activeSpans.map(span=>Object.freeze([...span])),
    key:[context.id,...context.activeSpans.flat()].join(":")}) : null;
  const recommended=context?.example && context.permission==="revealed" && surface==="leaves"
    ? [{...confirmedDemo,state:"confirmed-demo"}] : [];
  return {...empty,state:entries.length ? "available" : "missing", occurrence,
    sourceSentence:context?.source||null,
    cardKey:context ? form : null, // Read-only fixture projection of the ordinary wordTarget key.
    forms:entries.map(({head,formType})=>({head,formType})), entries, quick, recommended};
}
