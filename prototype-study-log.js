"use strict";

const studyDayPrefix = () => readingStorage + ".study-day.";
const studyDayFormat = /^\d{4}-\d{2}-\d{2}$/;
function studyDate(day) {
  if (!studyDayFormat.test(day)) return null;
  const date = new Date(day + "T12:00:00");
  return Number.isFinite(+date) && reviewDay(date) === day ? date : null;
}

function emptyStudyDay() {
  return {words:new Map(), sentences:new Map(), marked:new Map(), reviews:new Map(), completed:new Map()};
}

function studyWord(target) {
  if (!target || target.contextual || target.start !== target.end ||
      /\s/.test(target.text.trim()) || !/\p{L}/u.test(target.text)) return null;
  const language = targetLanguage(target), form = norm(target.text);
  const head = norm(target.entry?.head || (isEnglishLanguage(language) ?
    dictionary.wordForms[form] || offlineEntry(target.text,form)?.head : "") || target.text);
  return {head,key:JSON.stringify([language,head])};
}

// Pairs contain the first and the exclusive end word index, merged in source order.
function mergeStudyRanges(previous, incoming) {
  const pairs = [];
  for (const ranges of [previous,incoming]) {
    for (let index=0;index<ranges.length;index+=2) pairs.push([ranges[index],ranges[index+1]]);
  }
  pairs.sort(([a],[b])=>a-b);
  const result = [];
  for (const [first,end] of pairs) {
    if (result.length && first <= result.at(-1)) result[result.length-1] = Math.max(end,result.at(-1));
    else result.push(first,end);
  }
  return result;
}

function mergeStudyDay(local, incoming) {
  for (const [article,bySentence] of incoming.words) {
    if (!local.words.has(article)) local.words.set(article,new Map());
    const current = local.words.get(article);
    for (const [sentence,ranges] of bySentence) current.set(sentence,mergeStudyRanges(current.get(sentence) || [],ranges));
  }
  for (const [article,sentences] of incoming.sentences) {
    if (!local.sentences.has(article)) local.sentences.set(article,new Set());
    for (const sentence of sentences) local.sentences.get(article).add(sentence);
  }
  for (const section of ["marked","reviews","completed"]) for (const [key,entry] of incoming[section]) {
    const existing = local[section].get(key);
    if (!existing || entry.at > existing.at ||
        (entry.at === existing.at && Number(entry.active) < Number(existing.active)) ||
        (entry.at === existing.at && entry.active === existing.active &&
          (entry.article < existing.article || (entry.article === existing.article &&
            Object.hasOwn(entry,"word") && !Object.hasOwn(existing,"word"))))) {
      local[section].set(key,entry);
    }
  }
  return local;
}

function encodeStudyDay(day) {
  const order = (entries) => [...entries].sort(([a],[b]) => a < b ? -1 : a === b ? 0 : 1);
  return {
    words:order(day.words).map(([article,lines])=>[article,order(lines)]),
    sentences:order(day.sentences).map(([article,lines])=>[article,[...lines].sort()]),
    marked:order(day.marked),
    reviews:order(day.reviews),
    completed:order(day.completed),
  };
}

function decodeStudyDay(value) {
  const data = emptyStudyDay();
  const entries = (list, maximum=20000) => Array.isArray(list) ? list.slice(0,maximum)
    .filter((entry)=>Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string") : [];
  const sentenceKey = (id) => typeof id === "string" && /^[\w-]{1,120}$/.test(id);
  const index = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 20000;
  for (const [article,lines] of entries(value?.words)) {
    if (!validReadingMaterialId(article)) continue;
    const accepted = entries(lines).filter(([sentence,ranges]) => sentenceKey(sentence) &&
      Array.isArray(ranges) && ranges.length > 0 && ranges.length <= 40000 && ranges.length % 2 === 0 &&
      ranges.every((n,i)=>index(n) && (i === 0 || n > ranges[i-1])));
    if (accepted.length) data.words.set(article,new Map(accepted));
  }
  for (const [article,lines] of entries(value?.sentences)) {
    if (validReadingMaterialId(article) && Array.isArray(lines)) {
      const accepted = lines.slice(0,20000).filter(sentenceKey);
      if (accepted.length) data.sentences.set(article,new Set(accepted));
    }
  }
  for (const section of ["marked","reviews","completed"]) for (const [key,item] of entries(value?.[section])) {
    if (!key || key.length > 10000 || !item || typeof item.active !== "boolean" ||
        typeof item.article !== "string" || !validReadingMaterialId(item.article) ||
        !Number.isSafeInteger(item.at) || item.at <= 0 || item.at > 8640000000000000 ||
        (section === "completed" && key !== item.article)) continue;
    const word = typeof item.word === "string" && item.word.length <= 10000 && item.word ? item.word : null;
    if (section === "marked" && !word) continue;
    data[section].set(key,{article:item.article,at:item.at,active:item.active,
      ...(Object.hasOwn(item,"word") && section !== "completed" ? {word} : {})});
  }
  return data;
}

function decodeStudyDays(value) {
  const days = new Map();
  if (!Array.isArray(value)) return days;
  for (const row of value.slice(0,20000)) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || !studyDate(row[0])) continue;
    days.set(row[0],mergeStudyDay(days.get(row[0]) || emptyStudyDay(),decodeStudyDay(row[1])));
  }
  return days;
}

function createStudyLog() {
  const prefix = studyDayPrefix();
  const days = new Map(), pending = new Set();
  let timer = 0, revision = 0, warned = false;
  try {
    for (let i=0;i<localStorage.length;i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix) && studyDate(key.slice(prefix.length))) {
        days.set(key.slice(prefix.length),decodeStudyDay(readLocal(key,null)));
      }
    }
  } catch {}
  function bucket(day) {
    if (!days.has(day)) days.set(day,emptyStudyDay());
    return days.get(day);
  }
  function changed(day) {
    revision++;
    pending.add(day);
    if (!timer) timer = setTimeout(flush,1800);
  }
  function flush() {
    clearTimeout(timer);
    timer = 0;
    for (const day of pending) {
      const current = bucket(day);
      mergeStudyDay(current,decodeStudyDay(readLocal(prefix+day,null)));
      try {
        localStorage.setItem(prefix+day,JSON.stringify(encodeStudyDay(current)));
        pending.delete(day);
        warned = false;
      } catch {
        if (!warned) flash("今日学习活动暂时无法保存。可以从资料库导出备份。");
        warned = true;
        break;
      }
    }
  }
  window.addEventListener("storage",event=>{
    if (!event.key?.startsWith(prefix) || !event.newValue) return;
    const day = event.key.slice(prefix.length);
    if (!studyDate(day)) return;
    const incoming = decodeStudyDay(readLocal(event.key,null));
    const current = bucket(day);
    const before = JSON.stringify(encodeStudyDay(current));
    mergeStudyDay(current,incoming);
    const merged = JSON.stringify(encodeStudyDay(current));
    if (before !== merged) revision++;
    if (merged !== JSON.stringify(encodeStudyDay(incoming))) {
      pending.add(day);
      if (!timer) timer = setTimeout(flush,1800);
    }
  });
  function words(article) {
    return bucket(reviewDay()).words.get(article);
  }
  function recordWords(article,ranges) {
    if (!ranges.size) return;
    const day = reviewDay(), data = bucket(day);
    if (!data.words.has(article)) data.words.set(article,new Map());
    const lines = data.words.get(article);
    for (const [sentence,positions] of ranges) lines.set(sentence,mergeStudyRanges(lines.get(sentence) || [],positions));
    changed(day);
  }
  function recordAnalysis(article,sentence) {
    const day = reviewDay(), lines = bucket(day).sentences;
    if (!lines.has(article)) lines.set(article,new Set());
    if (!lines.get(article).has(sentence)) {
      lines.get(article).add(sentence);
      changed(day);
    }
  }
  function setEvent(section,day,key,article,active,word) {
    const items = bucket(day)[section];
    const entry = {article,active,at:Math.max(Date.now(),(items.get(key)?.at || 0)+1),
      ...(word !== undefined ? {word} : {})};
    items.set(key,entry);
    changed(day);
    return {day,key,entry};
  }
  function recordMark(target,active) {
    const day = reviewDay(), key = markKey(target), previous = bucket(day).marked.get(key);
    if (Boolean(previous?.active) === active) return;
    const word = previous?.word || studyWord(target)?.key;
    if (word) setEvent("marked",day,key,target.materialId,active,word);
  }
  function recordReview(target) {
    const day = reviewDay();
    const key = target.cardKey, previous = bucket(day).reviews.get(key);
    if (previous?.active && Object.hasOwn(previous,"word")) return null;
    const result = setEvent("reviews",day,key,target.materialId,true,studyWord(target)?.key ?? null);
    return previous?.active ? null : result;
  }
  function undoReview(receipt) {
    if (receipt && bucket(receipt.day).reviews.get(receipt.key) === receipt.entry) {
      setEvent("reviews",receipt.day,receipt.key,receipt.entry.article,false,receipt.entry.word);
    }
  }
  function recordCompletion(article,complete) {
    if (complete) setEvent("completed",reviewDay(),article,article,true);
    else {
      const day = [...days.keys()].sort().reverse().find((key)=>days.get(key).completed.get(article)?.active);
      if (day) setEvent("completed",day,article,article,false);
    }
  }
  function snapshot() {
    flush();
    return [...days].filter(([,value])=>Object.values(value).some((map)=>map.size))
      .sort(([a],[b])=>a.localeCompare(b)).map(([day,value])=>[day,encodeStudyDay(value)]);
  }
  function restore(entries) {
    for (const [day,value] of entries) {
      mergeStudyDay(bucket(day),value);
      changed(day);
    }
    flush();
  }
  return {days,words,recordWords,recordAnalysis,recordMark,recordReview,undoReview,recordCompletion,
    snapshot,restore,flush,revision:()=>revision};
}

function summarizeStudyDay(day) {
  const articles = new Map();
  const row = (id)=>{
    if (!articles.has(id)) articles.set(id,{words:0,sentences:0,reviews:0,completed:0});
    return articles.get(id);
  };
  if (day) {
    for (const [id,lines] of day.words) {
      for (const ranges of lines.values()) for (let i=0;i<ranges.length;i+=2) row(id).words += ranges[i+1]-ranges[i];
    }
    for (const [id,sentences] of day.sentences) row(id).sentences = sentences.size;
    for (const {article,active} of day.reviews.values()) if (active) row(article).reviews++;
    for (const {article,active} of day.completed.values()) if (active) row(article).completed++;
  }
  const total = {words:0,sentences:0,reviews:0,completed:0,articles};
  for (const value of articles.values()) for (const type of Object.keys(value)) total[type] += value[type];
  return total;
}

function studyVocabularyActivity(day,legacyWord) {
  const marked = new Set(), learned = new Set();
  for (const {active,word} of day?.marked.values() || []) if (active && word) marked.add(word);
  for (const [key,entry] of day?.reviews || []) {
    if (!entry.active) continue;
    const word = Object.hasOwn(entry,"word") ? entry.word : legacyWord(key);
    if (word) learned.add(word);
  }
  return {marked:marked.size,learned:learned.size};
}

function studyActivityLevel(row,scope) {
  const units = {words:100,sentences:3,reviews:5};
  const total = Object.entries(units).reduce((sum,[key,unit])=>sum+row[key]/unit,0);
  const value = scope === "all" ? total : row[scope]/units[scope];
  return value >= 6 ? 4 : value >= 3 ? 3 : value >= 1 ? 2 :
    value > 0 || (scope === "all" && row.completed) ? 1 : 0;
}

function createReadingActivity(log, reader, allowed) {
  let lastInput = -Infinity, interrupted = performance.now(), lastSample = interrupted;
  let credit = 0, analysisTimer = 0;
  const visible = new Set();
  const evidence = new Map();
  let evidenceDay = "", sampleTop = null, viewport;
  function resetEvidence() {
    evidence.clear();
    sampleTop = null;
  }
  const observer = new IntersectionObserver((entries)=>{
    viewport = undefined;
    for (const entry of entries) {
      if (!entry.target.isConnected) continue;
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
  },{root:reader});
  function observe() {
    observer.disconnect();
    visible.clear();
    interrupt(true);
    for (const block of reader.querySelectorAll(".paragraph,.question,.word-bank")) observer.observe(block);
  }
  function activity(event) {
    if (!event || event.isTrusted) lastInput = performance.now();
  }
  function interrupt(jump = false) {
    interrupted = performance.now();
    credit = 0;
    viewport = undefined;
    if (jump) resetEvidence();
  }
  reader.addEventListener("scroll",()=>interrupt(),{passive:true});
  function checkContinuity() {
    const day = reviewDay();
    if (day !== evidenceDay || (sampleTop !== null && Math.abs(reader.scrollTop-sampleTop) > reader.clientHeight*.85)) {
      resetEvidence();
    }
    evidenceDay = day;
  }
  function wordsInViewport() {
    if (viewport) return viewport;
    viewport = [];
    const bounds = reader.getBoundingClientRect();
    const ordered = [...visible].sort((a,b)=>a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    for (const block of ordered) {
      for (const node of block.querySelectorAll(".word[data-token]")) {
        const token = byWord.get(node.dataset.token);
        if (!token || !/\p{L}/u.test(node.textContent)) continue;
        const rect = node.getBoundingClientRect();
        if (!rect.height || rect.top < bounds.top+4 || rect.bottom > bounds.bottom-12 ||
            rect.left < bounds.left || rect.right > bounds.right) continue;
        viewport.push(token);
      }
    }
    return viewport;
  }
  function addWord(ranges,sentence,index) {
    if (!ranges.has(sentence)) ranges.set(sentence,[]);
    ranges.get(sentence).push(index,index+1);
  }
  function tick(now = performance.now()) {
    const elapsed = Math.min(1200,now-lastSample);
    lastSample = now;
    if (!allowed() || now-lastInput > 45000 || now-interrupted < 1100) { credit = 0; return; }
    checkContinuity();
    sampleTop = reader.scrollTop;
    // Estimate progress conservatively at up to 240 words per foreground minute.
    credit = Math.min(12,credit + elapsed*.004);
    let remaining = Math.floor(credit);
    const previous = log.words(material.id), added = new Map();
    for (const {sentence,index} of wordsInViewport()) {
      if (readingOrder.has(sentence)) {
        if (!evidence.has(sentence)) evidence.set(sentence,new Set());
        evidence.get(sentence).add(index);
      }
      if (!remaining) continue;
      const recorded = previous?.get(sentence);
      if (recorded?.some((start,i)=>i%2===0 && start <= index && index < recorded[i+1])) continue;
      addWord(added,sentence,index);
      remaining--;
    }
    if (added.size) log.recordWords(material.id,added);
    credit -= Math.floor(credit);
  }
  function anchor(target) {
    if (target.contextual || target.materialId !== material.id || !allowed() || !readingOrder.has(target.sentence)) return;
    checkContinuity();
    const order = readingOrder.get(target.sentence), added = new Map();
    for (const [sentence,words] of evidence) {
      const line = readingOrder.get(sentence);
      if (line > order) continue;
      for (const index of words) if (line < order || index < target.start) addWord(added,sentence,index);
    }
    const words = bySentence.get(target.sentence).words;
    for (let index=target.start;index<=target.end;index++) {
      if (/\p{L}/u.test(words[index]?.text || "")) addWord(added,target.sentence,index);
    }
    if (added.size) log.recordWords(material.id,added);
  }
  function analyze(article,sentence,stillOpen) {
    clearTimeout(analysisTimer);
    lastInput = -Infinity;
    analysisTimer = setTimeout(()=>{
      if (allowed() && stillOpen()) log.recordAnalysis(article,sentence);
    },1700);
  }
  return {observe,activity,interrupt,tick,analyze,anchor};
}
