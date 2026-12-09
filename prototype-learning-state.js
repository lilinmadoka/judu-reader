"use strict";

function decodeReadingPositions(entries) {
  if (!Array.isArray(entries) || entries.length > 50000) return [];
  return entries.flatMap((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2) return [];
    const [id, position] = pair;
    if (!validReadingMaterialId(id) || !position || typeof position !== "object") return [];
    const {sentence,text,word,paragraph,label,updatedAt} = position;
    if (typeof sentence !== "string" || !/^s\d+$/.test(sentence) ||
        typeof text !== "string" || !text.length || text.length > 10000 ||
        !Number.isSafeInteger(word) || word < 0 || word >= text.length ||
        !Number.isSafeInteger(paragraph) || paragraph < 1 ||
        typeof label !== "string" || label.length > 32 ||
        !Number.isSafeInteger(updatedAt) || updatedAt < 1) return [];
    return [[id,{sentence,text,word,paragraph,label,updatedAt}]];
  });
}

function mergeReadingPositions(positions, entries) {
  for (const [id,value] of entries) {
    if (value.updatedAt > (positions.get(id)?.updatedAt || 0)) positions.set(id,value);
  }
}

function createLearningState(storage) {
  function read() {
    try { return JSON.parse(storage.get()) || {}; }
    catch { return {}; }
  }
  const saved = read();
  const maps = {
    marks:new Map(saved.marks || []),
    ratings:new Map(saved.ratings || []),
    dueDates:new Map(saved.dueDates || []),
    choices:new Map(saved.choices || []),
    readingPositions:new Map(decodeReadingPositions(saved.readingPositions)),
    reviewMemory:new Map(decodeReviewMemory(saved.reviewMemory)),
    reviewConfusions:new Map(decodeReviewConfusions(saved.reviewConfusions)),
    reviewActivity:new Map(decodeReviewActivity(saved.reviewActivity)),
    wordLearning:new Map(decodeWordLearning(saved.wordLearning)),
    wordIgnores:new Map(decodeWordLearning(saved.wordIgnores,{pairs:true})),
    discriminationAttempts:new Map(decodeDiscriminationAttempts(saved.discriminationAttempts)),
  };
  const sets = {
    finished:new Set(saved.finished || []),
    startedPassages:new Set([
      ...(saved.startedPassages || []),...(saved.finished || []),
      ...[...maps.choices].filter(([,responses])=>Object.values(responses).some(Boolean)).map(([id])=>id),
      ...[...maps.marks.values()].map(({materialId})=>materialId),
    ]),
    closeReadPassages:new Set(saved.closeReadPassages || []),
  };
  const collections = {...maps,...sets};
  function refreshPositions() {
    mergeReadingPositions(maps.readingPositions,decodeReadingPositions(read().readingPositions));
  }
  function snapshot(last) {
    const latest=read();
    mergeReadingPositions(maps.readingPositions,decodeReadingPositions(latest.readingPositions));
    for (const [name,rows] of [
      ["wordLearning",decodeWordLearning(latest.wordLearning)],
      ["wordIgnores",decodeWordLearning(latest.wordIgnores,{pairs:true})],
      ["discriminationAttempts",decodeDiscriminationAttempts(latest.discriminationAttempts)],
    ]) {
      const local=maps[name];
      for (const [key,row] of rows) if (!local.has(key) || row.at>local.get(key).at) local.set(key,row);
    }
    return {last,...Object.fromEntries(Object.entries(collections).map(([key,values])=>[key,[...values]]))};
  }
  function save(last) {
    storage.set(JSON.stringify(snapshot(last)));
  }
  function restore(incoming,{last,exists,restoreBooks}) {
    const current = snapshot(last), restored = {};
    for (const name of ["marks","ratings","dueDates","choices"]) {
      const values = new Map(incoming[name]);
      for (const [key,value] of current[name]) {
        if (name === "marks") values.delete(key);
        values.set(key,name === "choices" ? {...values.get(key),...value} : value);
      }
      restored[name] = [...values];
    }
    for (const name of Object.keys(sets)) restored[name] = [...new Set([...incoming[name],...current[name]])];
    const positions = new Map(current.readingPositions);
    mergeReadingPositions(positions,incoming.readingPositions);
    restored.readingPositions = [...positions];

    const memory = new Map(current.reviewMemory);
    const recorded = new Set([...current.ratings,...current.dueDates].map(([key])=>key));
    for (const [key,value] of incoming.reviewMemory) {
      if (!memory.has(key) && !recorded.has(key)) memory.set(key,value);
    }
    restored.reviewMemory = [...memory];
    restored.reviewActivity = [...mergeReviewActivity(new Map(current.reviewActivity),incoming.reviewActivity)];
    restored.reviewConfusions = [...new Map([...incoming.reviewConfusions,...current.reviewConfusions])].slice(-500);
    restored.wordLearning = mergeWordRecords(current.wordLearning,incoming.wordLearning);
    restored.wordIgnores = mergeWordRecords(current.wordIgnores,incoming.wordIgnores);
    restored.discriminationAttempts = mergeWordRecords(current.discriminationAttempts,incoming.discriminationAttempts);
    const hasProgress = current.startedPassages.length || current.marks.length ||
      current.choices.length || current.readingPositions.length;
    restored.last = hasProgress || !exists(incoming.last) ? current.last : incoming.last;

    const previous = storage.get(), next = JSON.stringify(restored);
    storage.set(next);
    try { restoreBooks(); }
    catch (error) {
      if (storage.get() === next) {
        if (previous === null) storage.remove();
        else storage.set(previous);
      }
      throw error;
    }
    for (const [name,values] of Object.entries(maps)) {
      values.clear();
      for (const [key,value] of restored[name]) values.set(key,value);
    }
    for (const [name,values] of Object.entries(sets)) {
      values.clear();
      for (const key of restored[name]) values.add(key);
    }
    return restored.last;
  }
  return {saved,collections,refreshPositions,snapshot,save,restore};
}

const learningState = createLearningState({
  get:()=>localStorage.getItem(readingStorage),
  set:(text)=>localStorage.setItem(readingStorage,text),
  remove:()=>localStorage.removeItem(readingStorage),
});
const {saved,collections:{marks,ratings,dueDates,choices,readingPositions,reviewMemory,reviewConfusions,
  reviewActivity,wordLearning,wordIgnores,discriminationAttempts,finished,startedPassages,closeReadPassages}} = learningState;
