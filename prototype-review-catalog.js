"use strict";

function groupCards(positions) {
  const cards = new Map();
  for (const target of positions) {
    const key = target.cardKey;
    if (!cards.has(key)) cards.set(key,{key,target,occurrences:[]});
    const card = cards.get(key);
    card.occurrences.push(target);
    if (!card.target.entry && target.entry) card.target = target;
  }
  return [...cards.values()];
}

function canAnalyzeSourceSentence(source,text,finished) {
  return source.key !== "a" || finished || !/___\d+___/.test(text);
}

function createReviewCatalog({sources,positions,inRange,meaning,timing,finished}) {
  function byArticle({ownedOnly=false}={}) {
    const articles = new Map();
    for (const target of positions({ownedOnly})) {
      if (!articles.has(target.materialId)) articles.set(target.materialId,[]);
      articles.get(target.materialId).push(target);
    }
    for (const [id,targets] of articles) {
      if (sources(id)) articles.set(id,groupCards(targets));
      else articles.delete(id);
    }
    return articles;
  }

  function select(cards,{range,mode="consolidate",scope="all",seen,now=Date.now()}={}) {
    const analyses = new Map(), entries = [];
    let missing = 0;
    function playableAnalysis(target) {
      if (!analyses.has(target.materialId)) {
        const source = sources(target.materialId);
        const available = new Map();
        if (source) for (const line of source.sentences) {
          const text = line.displayEn || line.en;
          if (canAnalyzeSourceSentence(source,text,finished(target.materialId))) available.set(line.id,text);
        }
        analyses.set(target.materialId,available);
      }
      return analyses.get(target.materialId).get(target.sentence) === target.sourceText;
    }
    for (const card of cards || []) {
      const {key,target} = card;
      if (seen?.has(key) || !inRange(target,range)) continue;
      if (target.contextual && (mode === "quick" || !playableAnalysis(target))) continue;
      if (scope === "phrases" && target.start === target.end && !/\s/.test(target.text)) continue;
      if (scope === "context" && !target.contextual && !target.entry?.meaning) continue;
      const {reviewed,at} = timing(key);
      const state = !reviewed ? "new" : at <= now ? "due" : "scheduled";
      if ((["new","due","scheduled"].includes(mode) && mode !== state) ||
          (mode === "pending" && state === "scheduled")) continue;
      if (!meaning(target)) { missing++; continue; }
      entries.push({...card,state,at});
    }
    return {entries,missing};
  }

  return {byArticle,select};
}

function summarizeReviewCards({entries,missing},now = Date.now()) {
  const end = new Date(now);
  end.setHours(24,0,0,0);
  const summary = {mastered:0,due:0,waiting:0,newCount:0,unavailable:missing,soon:Infinity,oldest:Infinity,keys:[]};
  for (const {key,state,at} of entries) {
    if (state === "new") summary.newCount++;
    else if (state === "due") {
      summary.due++;
      summary.oldest = Math.min(summary.oldest,at);
      summary.keys.push(key);
    } else if (at < +end) {
      summary.waiting++;
      summary.soon = Math.min(summary.soon,at);
      summary.keys.push(key);
    }
  }
  return summary;
}

const priorityReviewDay = 86_400_000;

function rankPriorityReviews(cards,{frequency,misses,now}) {
  return cards.filter(({state})=>state !== "scheduled").map(card=>{
    const {exam = 0,other = 0,hits = 0} = frequency(card.target) || {};
    const overdue = card.state === "due" && card.at > 0 ? Math.max(0,(now-card.at)/priorityReviewDay) : 0;
    const frequencyScore = 4 * Math.log2(1 + 2*exam + other);
    const urgency = (card.state === "due" ? 2 : 0) + Math.min(3,overdue);
    const score = frequencyScore + urgency + Math.min(3,misses(card.key));
    return {...card,priority:{exam,other,hits,score,longOverdue:overdue >= 7}};
  }).sort((a,b)=>Number(b.priority.longOverdue)-Number(a.priority.longOverdue) ||
    b.priority.score-a.priority.score || b.priority.hits-a.priority.hits || a.at-b.at || a.key.localeCompare(b.key));
}

function priorityReviewCandidates() {
  const now = Date.now();
  const eligible = new Map();
  for (const cards of reviewCatalog.byArticle().values()) {
    const {entries} = reviewCatalog.select(cards,{range:readerSettings.reviewRange,now});
    for (const card of entries) {
      if (card.state === "scheduled") continue;
      const previous = eligible.get(card.key);
      if (!previous) {
        eligible.set(card.key,{...card,occurrences:[...card.occurrences]});
      } else {
        previous.occurrences.push(...card.occurrences);
        if (!previous.target.entry && card.target.entry) previous.target = card.target;
      }
    }
  }
  if (!eligible.size) return [];
  const cards = [...eligible.values()];
  return rankDueReviewCards(cards,now);
}

function rankDueReviewCards(cards,now) {
  if (!cards.length) return [];
  return rankPriorityReviews(cards,{now,frequency:reviewReadingFrequency(cards.map(({target})=>target)),
    misses:(key) => reviewMemory.get(key)?.history.slice(-5).filter(([,grade])=>grade === "again").length ||
      Number(ratings.get(key) === "again")});
}

function takePassageReviewBatch(ranked,limits) {
  const taken=[];
  const left={new:limits.new,due:limits.due};
  // Unlimited has no session total limit; pause after sixty for another explicit start.
  const checkpoint=left.new===Infinity && left.due===Infinity ? 60 : Infinity;
  for (const card of ranked) {
    if (taken.length===checkpoint) break;
    if (!(left[card.state]>0)) continue;
    left[card.state]--;
    taken.push(card);
  }
  return taken;
}

function reviewReadingFrequency(targets) {
  const grouped = new Map();
  const frequency = new Map();
  const lemmaCache = new Map();
  const corpusLanguage = (language) => isEnglishLanguage(language) ? "en" : language;
  function wordForm(text,language) {
    const form = norm(text);
    if (!isEnglishLanguage(language)) return form;
    if (!lemmaCache.has(form)) {
      const variants = OFFLINE_DICTIONARY.variants[form] || [];
      lemmaCache.set(form,variants.length === 1 ? variants[0][0] : form);
    }
    return lemmaCache.get(form);
  }
  function targetWords(target) {
    const language = targetLanguage(target);
    return tokensFor(target.text,language).map(({text})=>wordForm(text,language));
  }
  for (const target of targets) {
    const words = targetWords(target), language = corpusLanguage(targetLanguage(target));
    if (!words.length || words.length > 8) continue;
    if (!grouped.has(language)) grouped.set(language,new Map());
    const terms = grouped.get(language);
    if (!terms.has(words.length)) terms.set(words.length,new Set());
    terms.get(words.length).add(words.join(" "));
  }
  const seen = new Set();
  for (const paper of catalogue.values()) {
    const exam = catalogueIdPattern.test(paper.id) && Number(paper.id.slice(5,9)) <= new Date().getFullYear();
    for (const section of Object.keys(paper.sections)) {
      const source = getMaterial(paper.id+":"+section);
      const language = corpusLanguage(source.language);
      const terms = grouped.get(language);
      if (!terms) continue;
      const lines = source.sentences.map(displaySentence);
      const identity = language+"\n"+lines.join(" ").replace(/\s+/g," ").trim();
      if (seen.has(identity)) continue;
      seen.add(identity);
      const found = new Map();
      for (const line of lines) {
        const tokens = tokensFor(line,language);
        const forms = tokens.map(({text})=>wordForm(text,language));
        for (const [length,queries] of terms) {
          for (let index=0;index<=forms.length-length;index++) {
            const term = forms.slice(index,index+length).join(" ");
            if (!queries.has(term)) continue;
            // A phrase cannot match across a sentence, blank, or punctuation.
            const run = tokens.slice(index,index+length);
            if (run.some(({char},i)=>i>0 && /[^\s]/.test(line.slice(run[i-1].char+run[i-1].text.length,char)))) continue;
            found.set(term,(found.get(term) || 0)+1);
          }
        }
      }
      for (const [term,hits] of found) {
        const key = language+"\t"+term;
        if (!frequency.has(key)) frequency.set(key,{exam:0,other:0,hits:0});
        const count = frequency.get(key);
        count[exam ? "exam" : "other"]++;
        count.hits += Math.min(3,hits);
      }
    }
  }
  return target=>frequency.get(corpusLanguage(targetLanguage(target))+"\t"+targetWords(target).join(" "));
}
