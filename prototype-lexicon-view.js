"use strict";

const lexiconPOS = new Map(Object.entries({
  名词:"名词", 名词复数:"名词", 复数:"名词",
  动词:"动词", 及物动词:"动词", 不及物动词:"动词", 系动词:"动词",
  动词过去式:"动词", 动词过去分词:"动词", 动词现在分词:"动词", 短语动词:"短语动词",
  动词短语:"短语动词", 形容词:"形容词", 副词:"副词", 介词:"介词", 代词:"代词",
  助动词:"助动词", 情态动词:"情态动词", 连词:"连词", 感叹词:"感叹词", 缩写:"缩写", 短语:"短语",
}));

function senseGroups(senses, sourceFor, groupPOS = true) {
  const groups = new Map();
  const seen = new Map();
  senses.forEach(([pos,meaning,definition,example],index) => {
    if (!meaning) return;
    const label = ((pos || "").trim().replace(/\s+/g," "));
    const group = (groupPOS ? lexiconPOS.get(label) : null) || label || "其他";
    const key = JSON.stringify([label,meaning,definition || "",example || ""].map(value => value.trim().replace(/\s+/g," ")));
    const source = sourceFor(index);
    const duplicate = seen.get(key);
    if (duplicate) {
      if (!duplicate.sources.includes(source)) duplicate.sources.push(source);
      return;
    }
    const sense = {pos:label,meaning,definition,example,sources:[source]};
    seen.set(key,sense);
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push(sense);
  });
  return [...groups].map(([label,senses])=>({label,senses}));
}

function glossarySegments(value) {
  const open = "([（【", close = ")]）】";
  const terms = [];
  let depth = 0, start = 0;
  for (let i = 0; i < value.length; i++) {
    if (open.includes(value[i])) depth++;
    if (close.includes(value[i])) depth = Math.max(0,depth-1);
    if (!depth && ",，;；、".includes(value[i])) {
      terms.push(value.slice(start,i).trim());
      start=i+1;
    }
  }
  terms.push(value.slice(start).trim());
  return terms.filter(Boolean);
}

// An editorial display order for existing ECDICT meanings, independent of sentence and frequency.
const peekPriority = new Map([["run",{"动词":["奔跑","经营","运行"],"名词":["赛跑","奔跑的路程"]}]]);

function summarizeSenseGroup(group, head) {
  const original = [...new Set(group.senses.flatMap(({meaning})=>glossarySegments(meaning)))];
  const preferred = peekPriority.get(head)?.[group.label]?.filter(meaning=>original.includes(meaning)) || [];
  let summary = "";
  let count = 0;
  for (const term of new Set([...preferred,...original])) {
    const next = summary ? summary + "；" + term : term;
    // Keep each semantic unit whole, including qualifiers in parentheses.
    if (next.length>31) {
      if (!summary) return "完整释义见详解";
      break;
    }
    summary = next;
    if (++count===3) break;
  }
  return summary;
}

function dictionaryLookupView(item, {surface, language, source, supplemental = null}) {
  const english = /^en(?:-|$)/i.test(language);
  const groupSource = (index) => index < (item?.localSenseCount || 0) ? "句读常用义" : source;
  const senses = senseGroups(item?.senses || [],groupSource,english);
  const raw = senseGroups(supplemental?.senses || [],()=>"ECDICT",english);
  const existing = new Set(senses.map(group=>group.label));
  const rawOnlyGroups = raw.filter(group=>!existing.has(group.label));
  const common = [...senses,...rawOnlyGroups];
  const primaryHead = item?.head || surface;
  const forms = (item?.variants || []).filter(entry=>entry.head!==primaryHead).map(entry=>({
    head:entry.head,type:entry.type,groups:senseGroups(entry.senses,()=>"ECDICT",english),
    summary:senseGroups(formSenses(entry),()=>"ECDICT",english)[0],
    definitions:entry.definitions || [],
  }));
  const order = peekPriority.has(primaryHead)
    ? [...common.filter(x=>x.label==="动词"),...common.filter(x=>x.label!=="动词")] : common;
  const peek = [];
  if (order.length) {
    const first=order[0];
    peek.push({label:first.label,meaning:summarizeSenseGroup(first,primaryHead)});
    if (forms.length && forms[0].summary) {
      const variant=forms[0];
      peek.push({label:variant.head+" · "+variant.summary.label,meaning:summarizeSenseGroup(variant.summary,variant.head)});
    } else if (order[1]) {
      peek.push({label:order[1].label,meaning:summarizeSenseGroup(order[1],primaryHead)});
    }
  }
  return {head:primaryHead, surface, language, common, raw, forms, peek,
    hasMore:common.length>peek.length || forms.length>0 || Boolean(raw.length)};
}

function lexiconOccurrence(target, sentence, materialRevision) {
  if (!target || !sentence || target.sourceText!==sentence.display) return null;
  const first=sentence.words[target.start], last=sentence.words[target.end];
  if (!first || !last) return null;
  const start=first.char, end=last.char+last.text.length;
  if (start>=end || sentence.display.slice(start,end)!==target.text) return null;
  return {materialRevision, materialId:target.materialId, sentenceId:target.sentence,
    source:sentence.display, spans:[[start,end]]};
}

function lexiconOccurrenceMatches(a,b) {
  return Boolean(a && b && a.materialRevision===b.materialRevision && a.materialId===b.materialId &&
    a.sentenceId===b.sentenceId && a.source===b.source && a.spans[0][0]===b.spans[0][0] && a.spans[0][1]===b.spans[0][1]);
}
