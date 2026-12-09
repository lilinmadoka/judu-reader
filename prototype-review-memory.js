"use strict";

// ts-fsrs 5.2.3, pinned to the offline FSRS-6 implementation.
const recallScheduler = FSRS.fsrs({request_retention:.9,enable_fuzz:false,learning_steps:["5m"],relearning_steps:["10m"]});

function decodeReviewMemory(entries) {
  if (!Array.isArray(entries)) return [];
  const date = (n) => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
  return entries.slice(0,50000).filter((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || !pair[0] || pair[0].length > 10000) return false;
    const value = pair[1], card = value?.card;
    return card && date(card.due) && date(card.last_review) &&
      ["stability","difficulty","elapsed_days","scheduled_days","learning_steps","reps","lapses","state"].every((key) =>
        Number.isFinite(card[key]) && card[key] >= 0) && [0,1,2,3].includes(card.state) &&
      [0,1,2].includes(value.successDays) && Number.isFinite(value.lastDay) &&
      (value.masteredAt === 0 || date(value.masteredAt)) && Array.isArray(value.history) && value.history.length <= 64 && Array.isArray(value.articles) &&
      value.articles.every(validReadingMaterialId) &&
      value.history.every((event) => Array.isArray(event) && date(event[0]) && ["again","remembered"].includes(event[1]));
  });
}

function reviewDueAt(key) { return dueDates.get(key) || reviewMemory.get(key)?.card.due || 0; }
function hasReviewedCard(key) { return ratings.has(key) || dueDates.has(key) || reviewMemory.has(key); }

function reviewDay(now = new Date()) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
}

function decodeReviewActivity(rows) {
  const keys = (list) => Array.isArray(list) && list.length <= 50000 &&
    list.every((key) => typeof key === "string" && key.length > 0 && key.length <= 10000);
  return Array.isArray(rows) ? rows.slice(0,50000).filter((row) => {
    if (!Array.isArray(row) || row.length !== 2 || !validReadingMaterialId(row[0])) return false;
    const value = row[1];
    return value && typeof value.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.day) &&
      typeof value.full === "boolean" && keys(value.reviewed) && keys(value.passed);
  }) : [];
}

function mergeReviewActivity(current,incoming) {
  for (const [id,older] of incoming) {
    const local = current.get(id);
    if (!local) { current.set(id,older); continue; }
    const recent = local.day >= older.day ? local : older;
    const full = local.full || older.full;
    current.set(id,local.day === older.day ? {...recent,full,
      reviewed:[...new Set([...local.reviewed,...older.reviewed])],
      passed:[...new Set([...local.passed,...older.passed])]} : {...recent,full});
  }
  return current;
}

function noteReviewActivity(id,{key,passed = false,full = false}) {
  const previous = reviewActivity.get(id);
  const day = reviewDay();
  const today = previous?.day === day ? previous : {day,reviewed:[],passed:[]};
  reviewActivity.set(id,{day,full:full || Boolean(previous?.full),
    reviewed:key && !today.reviewed.includes(key) ? [...today.reviewed,key] : today.reviewed,
    passed:passed && !today.passed.includes(key) ? [...today.passed,key] : today.passed});
  saveReading();
  return previous;
}

function todayReviewCounts() {
  const day = reviewDay();
  const reviewed = new Set(), passed = new Set();
  for (const activity of reviewActivity.values()) {
    if (activity.day !== day) continue;
    for (const key of activity.reviewed) reviewed.add(key);
    for (const key of activity.passed) passed.add(key);
  }
  return {reviewed:reviewed.size,passed:passed.size};
}

function gradeRecall(key, score, now = new Date()) {
  const prior = reviewMemory.get(key);
  if (prior && +now <= prior.card.last_review) now = new Date(prior.card.last_review + 1);
  const previous = {key,memory:prior,rating:ratings.get(key),due:dueDates.get(key)};
  const {card} = recallScheduler.next(prior?.card || FSRS.createEmptyCard(now),now,
    score === "remembered" ? FSRS.Rating.Good : FSRS.Rating.Again);
  const at = now.getTime();
  const today = new Date(at);
  today.setHours(0,0,0,0);
  const success = score === "remembered";
  const successDays = success ? Math.min(2,(prior?.successDays || 0) + Number(prior?.lastDay !== +today)) : 0;
  const due = +card.due;
  const masteredAt = prior?.masteredAt || (successDays >= 2 && card.scheduled_days >= 7 ? at : 0);
  const articles = prior?.masteredAt ? prior.articles : masteredAt ?
    [...new Set([...marks.values()].filter((target) => target.cardKey === key).map(({materialId}) => materialId))] : [];
  const record = {card:{...card,due,last_review:+card.last_review},successDays,lastDay:success ? +today : 0,masteredAt,articles,
    history:[...(prior?.history || []).slice(-63),[at,score]]};
  reviewMemory.set(key,record);
  ratings.set(key,score);
  dueDates.set(key,due);
  saveReading();
  return {...previous,record};
}

function undoRecall(change) {
  if (!change || reviewMemory.get(change.key) !== change.record) return false;
  for (const [map,value] of [[reviewMemory,change.memory],[ratings,change.rating],[dueDates,change.due]]) {
    if (value === undefined) map.delete(change.key);
    else map.set(change.key,value);
  }
  saveReading();
  return true;
}

function decodeReviewConfusions(entries) {
  return Array.isArray(entries) ? entries.slice(-500).filter((row) => Array.isArray(row) && row.length === 2 &&
    typeof row[0] === "string" && row[0].length <= 500 && validReadingMaterialId(row[1]?.materialId) &&
    [row[1].word,row[1].other].every((text)=>typeof text === "string" && text.length <= 180) &&
    Number.isSafeInteger(row[1].count) && row[1].count > 0) : [];
}

function recordReviewConfusion(materialId,word,other) {
  const key = JSON.stringify([materialId,norm(word),norm(other)]);
  const count = (reviewConfusions.get(key)?.count || 0) + 1;
  reviewConfusions.delete(key);
  reviewConfusions.set(key,{materialId,word,other,count});
  if (reviewConfusions.size > 500) reviewConfusions.delete(reviewConfusions.keys().next().value);
  saveReading();
}
