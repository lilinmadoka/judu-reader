"use strict";

const reviewWordGroups = [
  [["adapt","动词","适应；改编","change to suit a new situation"],
   ["adopt","动词","采纳；收养","start using something or take a child into your family"],
   ["adept","形容词","熟练的","skilled at doing something"],
   ["adjust","动词","调整","change something slightly"]],
  [["affect","动词","影响","have an effect on something"],
   ["effect","名词","结果；效果","a result produced by an action"],
   ["infect","动词","感染","spread a disease to someone or something"],
   ["defect","名词","缺陷","a fault that makes something imperfect"]],
  [["accept","动词","接受","agree to take or receive something"],
   ["except","介词","除……之外","leaving someone or something out"],
   ["expect","动词","预料；期待","think that something is likely to happen"],
   ["aspect","名词","方面","one part or feature of a situation"]],
  [["access","名词","进入或使用的机会","the right or chance to use or enter something"],
   ["assess","动词","评估","judge the quality, value or amount of something"],
   ["excess","名词","过量","an amount beyond what is needed"],
   ["success","名词","成功","the achievement of a goal"]],
  [["career","名词","职业生涯","the course of someone's working life"],
   ["carrier","名词","运送者；载体","someone or something that carries people or things"],
   ["care","名词","照料；关心","attention given to keep someone or something well"],
   ["carer","名词","照护者","someone who looks after a person needing help"]],
  [["pension","名词","养老金","money paid regularly after retirement"],
   ["passion","名词","强烈的热爱","a very strong feeling or interest"],
   ["tension","名词","紧张；张力","a state of strain or unease"],
   ["portion","名词","一部分；一份","a part or share of something"]],
  [["occupation","名词","职业","the work that someone does"],
   ["occasion","名词","场合；时机","a particular time or event"],
   ["operation","名词","运作；手术","the way something works, or a surgical procedure"],
   ["obligation","名词","义务","something that someone is required to do"]],
  [["economic","形容词","经济的","relating to the economy"],
   ["economical","形容词","节约的","using money or resources without waste"],
   ["economist","名词","经济学家","a specialist in economics"],
   ["economics","名词","经济学","the study of how goods and resources are used"]],
  [["personal","形容词","个人的","belonging to or concerning one individual"],
   ["personnel","名词","全体员工","the people employed by an organization"],
   ["physical","形容词","身体的；物理的","relating to the body or to material things"],
   ["physician","名词","医生","a doctor trained to treat illness"]],
  [["retirement","名词","退休","the period or act of leaving working life"],
   ["requirement","名词","要求；必备条件","something that is needed or demanded"],
   ["recruitment","名词","招聘；招募","the process of finding people to join an organization"],
   ["refinement","名词","改进；提纯","an improvement or the removal of impurities"]],
  [["isolation","名词","隔离；孤立","the state of being separated from others"],
   ["insulation","名词","隔热；绝缘","protection against heat loss, sound or electricity"],
   ["installation","名词","安装","the process of putting equipment in place"],
   ["illustration","名词","插图；例证","a picture or example that explains something"]],
  [["principal","形容词","主要的","most important"],
   ["principle","名词","原则","a basic rule or belief"],
   ["practical","形容词","实用的","useful in real situations"],
   ["potential","形容词","潜在的","possible but not yet actual"]],
  [["compliment","名词","赞美","a remark expressing admiration or praise"],
   ["complement","动词","补充；衬托","combine well with something to make it better"],
   ["complaint","名词","抱怨；投诉","a statement that something is wrong or unsatisfactory"],
   ["component","名词","组成部分","one part of a larger whole"]],
  [["conscious","形容词","有意识的；清醒的","awake or aware of what is happening"],
   ["conscience","名词","良知","the sense of right and wrong"],
   ["cautious","形容词","谨慎的","careful to avoid risks"],
   ["curious","形容词","好奇的","eager to know or learn something"]],
  [["tend","动词","往往；倾向于","be likely to do something"],
   ["trend","名词","趋势","a general direction of change"],
   ["tender","形容词","柔嫩的；温柔的","soft or gentle"],
   ["attend","动词","出席","go to an event or place"]],
  [["vary","动词","变化；有差异","change or be different in different situations"],
   ["very","副词","非常","to a high degree"],
   ["verify","动词","核实","check that something is true or accurate"],
   ["vast","形容词","广阔的","extremely large in size or amount"]],
  [["quit","动词","辞职；停止","leave a job or stop doing something"],
   ["quite","副词","相当；完全","fairly or completely, depending on context"],
   ["quiet","形容词","安静的","making little or no noise"],
   ["quote","动词","引用","repeat someone else's words"]],
  [["desert","名词","沙漠","a very dry area of land"],
   ["dessert","名词","甜点","sweet food eaten after a meal"],
   ["deserve","动词","值得；应得","be worthy of a particular result or treatment"],
   ["desire","名词","渴望","a strong wish for something"]],
  [["later","副词","随后","at a time after the present or one already mentioned"],
   ["latter","形容词","后者的；后半的","relating to the second of two things or the later part"],
   ["latest","形容词","最新的","most recent"],
   ["least","副词","最少地","to the smallest degree"]],
  [["stationary","形容词","静止的","staying in one place without moving"],
   ["stationery","名词","文具","paper and other materials for writing"],
   ["stability","名词","稳定性","the quality of remaining steady"],
   ["strategy","名词","策略","a plan for achieving a goal"]],
  [["organism","名词","生物体","an individual living thing"],
   ["organ","名词","器官","a part of the body that has a particular function"],
   ["organic","形容词","有机的","relating to living things or compounds containing carbon"],
   ["organization","名词","组织；机构","a group of people working toward a shared purpose"]],
  [["effective","形容词","有效的","producing the result that was intended"],
   ["efficient","形容词","高效的","working well without wasting time or resources"],
   ["affective","形容词","情感的","relating to feelings or emotions"],
   ["defective","形容词","有缺陷的","having a fault that prevents proper function"]],
  [["sedative","名词","镇静剂","a drug that calms someone or makes them sleepy"],
   ["sedentary","形容词","久坐的","involving much sitting and little physical activity"],
   ["sensitive","形容词","敏感的","easily affected or quick to notice changes"],
   ["sensible","形容词","明智的","showing good judgment"]],
  [["prescribe","动词","开处方","officially direct someone to use a medicine or treatment"],
   ["proscribe","动词","禁止","officially forbid something"],
   ["describe","动词","描述","say what someone or something is like"],
   ["subscribe","动词","订阅","arrange to receive something regularly"]],
  [["interfere","动词","干涉；干扰","get involved or get in the way of something"],
   ["infer","动词","推断","reach a conclusion based on evidence"],
   ["intervene","动词","介入","become involved in a situation to change what happens"],
   ["prefer","动词","更喜欢","like one thing more than another"]],
];

const curatedReviewWords = new Map(reviewWordGroups.flat().map(([head,pos,zh,en]) =>
  [head,{head,pos,zh,en}]));

function reviewParts(text) {
  return text.split(/[，,；;、／/]/).map((part) => part.replace(/[（(][^）)]*[）)]/g,"")
    .replace(/[^\p{L}\p{N}]/gu,"")).filter(Boolean);
}

function relatedReviewMeaning(a,b) {
  return reviewParts(a).some((left) => reviewParts(b).some((right) => left === right ||
    (Math.min(left.length,right.length) >= 2 && (left.includes(right) || right.includes(left)))));
}

function reviewPartOfSpeech(pos) {
  return (/副词|形容词|代词|数词|名词|动词|介词|连词/.exec(pos || "") || [pos || ""])[0];
}

function reviewFirstSense(item) {
  const [pos,zh,en] = item?.senses.find((sense) => /\p{Script=Han}/u.test(sense[1])) || [];
  return zh ? {head:item.head,pos,zh,en} : null;
}

function reviewDictionaryPool() {
  const pool = new Map(curatedReviewWords);
  for (const item of [...Object.values(dictionary.words),...customDictionary.values()]) {
    const sense = reviewFirstSense(item);
    if (sense?.en && /^[a-z]+$/i.test(sense.head) && !pool.has(norm(sense.head))) {
      pool.set(norm(sense.head),sense);
    }
  }
  // The source keeps its Chinese senses and English definitions in separate lists.
  // Use a source gloss as a bilingual option only when the pairing is unambiguous.
  const heads = readerSettings.reviewRange.startsWith("cet6") ? new Set([...CET4_WORDS,...CET6_WORDS]) : CET4_WORDS;
  for (const head of heads) {
    if (pool.has(head) || !Object.hasOwn(OFFLINE_DICTIONARY.entries,head)) continue;
    const [,senses,definitions] = OFFLINE_DICTIONARY.entries[head];
    if (senses.length !== 1 || definitions.length !== 1) continue;
    const [pos,zh] = senses[0], [englishPos,en] = definitions[0];
    if (reviewParts(zh).length === 1 && /\p{Script=Han}/u.test(zh) &&
        reviewPartOfSpeech(pos) === reviewPartOfSpeech(englishPos) && en.length <= 95) {
      pool.set(head,{head,pos,zh,en});
    }
  }
  return pool;
}

function spellingDistance(word,other) {
  let row = Array.from({length:other.length+1},(_,i) => i);
  for (const [i,letter] of [...word].entries()) {
    let previous = row[0];
    row[0] = i+1;
    for (let j=1; j<=other.length; j++) {
      const above = row[j];
      row[j] = Math.min(above+1,row[j-1]+1,previous+Number(letter !== other[j-1]));
      previous = above;
    }
  }
  return row[other.length];
}

function reviewMeaning(target, item) {
  const context = target.entry?.meaning;
  if (context && /\p{Script=Han}/u.test(context)) {
    return {head:target.entry.head || target.text,pos:target.entry.pos,zh:context,en:""};
  }
  if (isAnalysisMark(target)) return {head:target.text,zh:"",en:""};
  item ??= dictionaryEntry(target);
  const senses = (item?.senses || []).filter((sense) => /\p{Script=Han}/u.test(sense[1]));
  if (!senses.length) return isEnglishLanguage(targetLanguage(target)) ? curatedReviewWords.get(norm(target.text)) || null : null;
  return {head:item.head,pos:senses[0][0],zh:senses[0][1],en:senses[0][2]};
}

function makeArticleReviewQuestion(target,pool) {
  const item = dictionaryEntry(target);
  const variants = item?.variants || [];
  const inflection = variants.length === 1 && /复数|过去|现在分词|第三人称|比较级|最高级/.test(variants[0].type) ?
    variants[0] : null;
  const head = norm(inflection?.head || item?.head || target.text);
  const ordinary = curatedReviewWords.get(head) || reviewFirstSense(item);
  const context = target.entry?.meaning;
  const correct = context && /\p{Script=Han}/u.test(context) ?
    {head:target.entry.head || head,zh:context,pos:target.entry.pos || ordinary?.pos,
      en:ordinary && relatedReviewMeaning(context,ordinary.zh) ? ordinary.en : ""} : ordinary;
  if (!correct) return null;
  const knownMeanings = [context,correct.zh,...(item?.senses || []).map(([,zh]) => zh)].filter(Boolean);
  const roots = new Set([norm(target.text),head,norm(correct.head),...variants.map((entry) => norm(entry.head))]);
  const family = new Set(familyLinks(head).map(([related]) => related));
  const linked = new Set(reviewWordGroups.filter((group) => group.some(([word]) => roots.has(word)))
    .flatMap((group) => group.map(([word]) => word)));
  for (const [a,b] of Object.entries(confusableWords)) {
    if (roots.has(a)) linked.add(b);
    if (roots.has(b)) linked.add(a);
  }
  const word = /^[a-z]+$/.test(head) ? head : "";
  const pos = reviewPartOfSpeech(correct.pos);
  const candidates = [];
  for (const [form,entry] of pool) {
    if (!reviewWordInRange(form)) continue;
    if (roots.has(form) || (!linked.has(form) && family.has(form)) ||
        knownMeanings.some((zh) => relatedReviewMeaning(zh,entry.zh))) continue;
    const samePos = Boolean(pos && reviewPartOfSpeech(entry.pos) === pos);
    const distance = word && Math.abs(word.length-form.length) <= 2 ? spellingDistance(word,form) : Infinity;
    const similar = distance <= (word.length >= 7 ? 3 : 2) && word.length >= 4 &&
      (word.slice(0,2) === form.slice(0,2) || word.slice(-2) === form.slice(-2) || distance <= 1);
    const score = (linked.has(form) ? 100 : 0) + (similar ? 32-distance*5 : 0) +
      (samePos ? 6 : 0) + (CET4_WORDS.has(form) ? 2 : 0) + Math.random();
    candidates.push({entry,score});
  }
  candidates.sort((a,b) => b.score-a.score);
  const options = [{...correct,correct:true}];
  for (const {entry} of candidates) {
    if (options.some((option) => relatedReviewMeaning(option.zh,entry.zh))) continue;
    options.push(entry);
    if (options.length === 4) return {target,options:shuffle(options)};
  }
  return null;
}

const reviewModes = [["consolidate","巩固本篇"],["due","到期复习"],["new","刚标记"],["quick","易混词快测"]];
const reviewScopes = [["all","本篇全部"],["phrases","短语"],["context","语境义"]];
const reviewRetrySpacingMs = 9000;

function createArticleReview() {
  const reader = get("reader"), inspector = get("inspector"), workspace = get("workspace");
  const panel = get("article-review"), body = get("article-review-body"), footer = get("article-review-footer");
  const reading = get("inspector-reading"), detailContent = get("inspect-content"), detailKind = get("inspect-kind");
  const matching = get("matching"), settings = get("reader-settings");
  const time = get("article-review-seconds"), meter = get("article-review-meter");
  const timing = time.parentElement;
  const reviewTitle = get("article-review-title"), prioritySource = get("priority-review-source");
  const drillPanel=get("word-discrimination");
  const reviewDialogOpen=()=>settings.open || get("idle-dialog").open || get("dictionary-search").open;
  const discrimination=createDiscriminationUI(drillPanel,{
    canRespond:()=>Boolean(session?.drill && !session.paused && !document.hidden && !reviewDialogOpen()),
    canContinue:(kind)=>kind!=="only" || (readerSettings.insertDiscrimination && session.range===readerSettings.reviewRange),
    changed() { updateShortcutHints(); keepRound(); },
    finish(kind,result) {
      if (!session) return;
      session.drill=false;
      body.hidden=false;
      if (session.smart) for (const key of Object.keys(result)) session.drillResult[key]+=result[key];
      if (kind==="inserted") advance(false);
      else if (kind==="only") {
        session.range=readerSettings.reviewRange;
        finishBatch();
      }
      else {
        try { sessionStorage.removeItem(continuationKey()); } catch {}
        if (session.special) exit();
        else setup();
      }
    },
  });
  const detailActions = document.createElement("div");
  detailActions.className = "detail-review-actions";
  let session, reviewSpeech, detail, highlighted = [], timer = 0, remaining = 0, deadline = null;
  const activePhases = ["answer","confirm","forgot","quick-feedback","retry-gap"];
  const continuationKey = () => "judu-reader.timed-recall.v1:" + material.id + (session.special ? ":discrimination" : "");
  const currentQuestion = () => session.queue[session.index];
  const emptyResult = () => ({correct:0,again:0,skipped:0,confusions:[]});
  const emptyDrillResult = () => ({correct:0,wrong:0,unsure:0,skipped:0});
  const freshReviewState = () => ({checked:false,needsPractice:false,passed:false,streak:0,readyAt:0});

  function stopReviewSpeech() {
    if (reviewSpeech) stopPronunciation(reviewSpeech);
    reviewSpeech = undefined;
  }

  function keepRound() {
    if (!session || session.priority) return;
    try {
      if (session.phase === "complete") { sessionStorage.removeItem(continuationKey()); return; }
      if ((session.smart && session.mode==="smart") || session.special) {
        if (!session.drill && !activePhases.includes(session.phase)) return;
        const line = session.line && {token:session.line.node.dataset.token,top:session.line.top};
        sessionStorage.setItem(continuationKey(),JSON.stringify({
          flow:3,range:session.range,index:session.index,phase:session.phase,seen:[...session.seen],
          normalSeenBatch:[...session.normalSeenBatch],normalAnswers:session.normalAnswers,nearWords:session.nearWords,
          drillSeen:[...session.drillSeen],insertedCount:session.insertedCount,insertedTargets:[...session.insertedTargets],tailUsed:session.tailUsed,
          result:session.result,drillResult:session.drillResult,drill:discrimination.snapshot(),
          remaining:deadline === null ? remaining : Math.max(0,deadline-performance.now()),budget:meter.max,
          readerScroll:session.readerScroll,inspectorScroll:session.inspectorScroll,line,
          queue:session.queue.map(({target,review}) => [target.cardKey,review]),
        }));
        return;
      }
      if (session.drill==="standalone") return;
      if (!activePhases.includes(session.phase)) return;
      sessionStorage.setItem(continuationKey(),JSON.stringify({
        flow:2,mode:session.mode,scope:session.scope,range:session.range,seen:[...session.seen],
        index:session.index,phase:session.phase,choice:session.choice,result:session.result,
        resumeAfterDrill:session.drill==="inserted",normalAnswers:session.normalAnswers,
        insertedCount:session.insertedCount,insertedTargets:[...session.insertedTargets],
        remaining:deadline === null ? remaining : Math.max(0,deadline-performance.now()),
        budget:meter.max,queue:session.queue.map(({target,options,review}) => [target.cardKey,options,review]),
      }));
    } catch {}
  }

  function restoreSmartRound(data) {
    if (!session.smart && !session.special) return false;
    const validDrill=discrimination.validSnapshot(data.drill);
    if (data.range!==session.range || !Array.isArray(data.queue) || !Number.isInteger(data.index) ||
        data.index < -1 || data.index >= data.queue.length ||
        (data.drill && !validDrill) || (!validDrill && (!activePhases.includes(data.phase) || data.index<0)) ||
        (session.special && data.drill?.kind!=="standalone") ||
        (session.smart && data.drill?.kind==="standalone") ||
        (data.drill?.kind==="inserted" && data.index<0) ||
        (data.drill?.kind==="only" && (data.queue.length || data.index!==-1)) ||
        (session.smart && validDrill && data.drill.questions.some(({question})=>question.materialId!==material.id)) ||
        !Number.isFinite(data.remaining) || data.remaining<0 || !Number.isFinite(data.budget) ||
        data.budget>120000 || data.budget<data.remaining) return false;
    const available=new Map(reviewCatalog.select(session.cards,{range:session.range}).entries
      .map(({key,target})=>[key,target]));
    const queue=data.queue.map(([key,review])=>({target:available.get(key),review}));
    if (queue.some(({target,review})=>!target || !review ||
        !["checked","needsPractice","passed"].every(key=>typeof review[key]==="boolean") ||
        ![0,1,2].includes(review.streak) || !Number.isFinite(review.readyAt))) return false;
    const fromList=(key,test)=>Array.isArray(data[key]) ? data[key].filter(test) : [];
    const number=(value)=>Number.isSafeInteger(value) && value>=0 ? value : 0;
    const restoreCounts=(defaultCounts,stored)=>Object.fromEntries(Object.entries(defaultCounts).map(([key,value])=>
      [key,Array.isArray(value) ? (Array.isArray(stored?.[key]) ? stored[key] : value) : number(stored?.[key])]));
    const savedLine=Number.isFinite(data.line?.top) && bySentencePosition.get(data.line.token);
    Object.assign(session,{queue,index:data.index,phase:data.phase,seen:new Set(fromList("seen",key=>available.has(key))),
      normalSeenBatch:new Set(fromList("normalSeenBatch",key=>available.has(key))),
      normalAnswers:number(data.normalAnswers),nearWords:fromList("nearWords",lexicalId).slice(-2),
      drillSeen:new Set(fromList("drillSeen",key=>typeof key==="string")),
      insertedCount:Math.min(3,number(data.insertedCount)),insertedTargets:new Set(fromList("insertedTargets",lexicalId)),
      tailUsed:data.tailUsed===true,
      result:restoreCounts(emptyResult(),data.result),drillResult:restoreCounts(emptyDrillResult(),data.drillResult),
      speakPending:data.phase==="answer",undo:null,
      readerScroll:Number.isFinite(data.readerScroll) ? data.readerScroll : session.readerScroll,
      inspectorScroll:Number.isFinite(data.inspectorScroll) ? data.inspectorScroll : session.inspectorScroll,
      line:savedLine ? {pane:reader,node:savedLine,top:data.line.top} : session.line,
    });
    remaining=data.remaining;
    meter.max=data.budget;
    if (validDrill && (session.special || readerSettings.insertDiscrimination || data.drill.phase==="feedback")) {
      showDiscrimination(data.drill.kind);
      return discrimination.restore(data.drill);
    }
    if (data.drill?.kind==="only") { setup(); return true; }
    if (data.drill?.kind==="inserted") { advance(false); return true; }
    meter.hidden=time.hidden=false;
    if (session.phase==="retry-gap") renderRetryGap();
    else renderCard();
    syncTimer();
    return true;
  }

  function restoreRound(mode) {
    try {
      const data = JSON.parse(sessionStorage.getItem(continuationKey()) || "null");
      if (data?.flow===3) return restoreSmartRound(data);
      if (session.special) return false;
      if (!data || !reviewModes.some(([key]) => key === data.mode) || (mode && data.mode !== mode) ||
          (data.mode === "quick" && data.phase === "retry-gap") ||
          !activePhases.includes(data.phase) || !Array.isArray(data.queue) || !Number.isInteger(data.index) ||
          data.index < 0 || data.index >= data.queue.length || !Number.isFinite(data.remaining) || data.remaining < 0 ||
          !Number.isFinite(data.budget) || data.budget > 120000 || data.budget < data.remaining) return false;
      if ((data.range || "all") !== session.range || (data.mode !== "quick" && data.flow !== 2)) {
        sessionStorage.removeItem(continuationKey());
        return false;
      }
      const targets = new Map(session.cards.map(({key,target}) => [key,target]));
      const queue = data.queue.map(([key,choices,review]) => ({target:targets.get(key),options:choices,review}));
      const modeForRestore = data.mode === "quick" ? "quick" : "consolidate";
      const playable = new Set(reviewCatalog.select(session.cards,{range:session.range,mode:modeForRestore}).entries.map(({key})=>key));
      if (queue.some(({target,options:choices}) => !target || !playable.has(target.cardKey) || (data.mode === "quick" &&
          (!Array.isArray(choices) || choices.length !== 4 || choices.some((item) =>
            !item || typeof item.zh !== "string" || typeof item.head !== "string" || (!item.correct && !reviewWordInRange(item.head))))))) return false;
      if (data.mode !== "quick" && queue.some(({review}) => !review ||
          !["checked","needsPractice","passed"].every((key)=>typeof review[key] === "boolean") ||
          ![0,1,2].includes(review.streak) || !Number.isFinite(review.readyAt))) return false;
      const seen = new Set(data.mode === "quick" ? data.queue.slice(0,data.index).map(([key])=>key) : []);
      if (Array.isArray(data.seen)) for (const key of data.seen) if (targets.has(key)) seen.add(key);
      const scope = reviewScopes.some(([key]) => key === data.scope) ? data.scope : "all";
      const insertedTargets=new Set(Array.isArray(data.insertedTargets) ? data.insertedTargets.filter(lexicalId) : []);
      Object.assign(session,{...data,scope,range:session.range,seen,queue,undo:null,insertedTargets,
        normalAnswers:Number.isSafeInteger(data.normalAnswers) ? data.normalAnswers : 0,
        insertedCount:Number.isSafeInteger(data.insertedCount) ? data.insertedCount : 0,
        speakPending:data.phase === "answer"});
      if (data.resumeAfterDrill) { advance(false); return true; }
      remaining = data.remaining;
      meter.max = data.budget;
      meter.hidden = time.hidden = false;
      if (session.phase === "retry-gap") renderRetryGap();
      else renderCard();
      syncTimer();
      return true;
    } catch { return false; }
  }

  function suspendTimer() {
    clearTimeout(timer);
    if (deadline !== null) remaining = Math.max(0,deadline-performance.now());
    deadline = null;
  }

  function syncTimer() {
    if (!session || session.drill || session.pickingConfusion || !activePhases.includes(session.phase)) return;
    clearTimeout(timer);
    const paused = session.paused || document.hidden || reviewDialogOpen();
    if (paused) {
      suspendTimer();
      stopReviewSpeech();
    } else deadline ??= performance.now() + remaining;
    const left = deadline === null ? remaining : Math.max(0,deadline-performance.now());
    const label = session.phase === "answer" ? "回想" : session.phase === "retry-gap" ? "再试" : "释义";
    time.textContent = paused ? label + "已暂停" : label + " · " + Math.ceil(left/1000) + " 秒";
    meter.value = left;
    if (paused) { keepRound(); return; }
    if (!left) {
      if (session.phase === "answer") respond("timeout");
      else if (session.phase === "retry-gap") presentQuestion();
      else {
        if (session.phase === "confirm") applyAttempt("unconfirmed");
        advance();
      }
      return;
    }
    if (session.phase === "answer" && session.speakPending) {
      session.speakPending = false;
      const target = currentQuestion().target;
      if (readerSettings.reviewPronounce) reviewSpeech = playPronunciation(target.text,{automatic:true,language:targetLanguage(target)});
    }
    timer = setTimeout(syncTimer,Math.max(12,left-(Math.ceil(left/1000)-1)*1000));
  }

  function beginTimer(seconds) {
    suspendTimer();
    remaining = seconds*1000;
    meter.max = remaining;
    meter.hidden = time.hidden = false;
    syncTimer();
    keepRound();
  }

  function clearHighlight() {
    for (const node of highlighted) node.classList.remove("article-review-highlight");
    highlighted = [];
  }

  function align() {
    const word = highlighted[0];
    if (!word) return;
    if (bookCamera.active()) { bookCamera.focus(word,false); return; }
    const spot = word.getBoundingClientRect().top-reader.getBoundingClientRect().top;
    reader.scrollTop += spot-Math.min(215,reader.clientHeight*.33);
  }

  function highlight(target) {
    clearHighlight();
    const source = target && markedSourceSentence(target);
    if (!source) return;
    if (target.contextOnly) {
      goToSource(bySentencePosition.get(source.id+":0"));
      return;
    }
    for (let index=target.start;index<=target.end;index++) {
      const word = bySentencePosition.get(source.id+":"+index);
      if (!word) continue;
      word.classList.add("article-review-highlight");
      highlighted.push(word);
    }
    align();
  }

  function showTool(on) {
    if (!on) clearDetailReview();
    workspace.toggleAttribute("data-article-review",on);
    inspector.setAttribute("aria-label",on ? "生词复习" : "详细解释");
    panel.hidden = !on;
    reading.hidden = on;
    get("review-tab").setAttribute("aria-pressed",String(on));
    get("inspect-explain-tab").setAttribute("aria-pressed",String(!on));
  }

  function pause() {
    if (!session || session.paused) return false;
    suspendTimer();
    stopReviewSpeech();
    session.paused = true;
    const scroller = session.phase === "matching" ? matching : body;
    session.reviewScroll = scroller.scrollTop;
    keepRound();
    clearHighlight();
    showTool(false);
    inspector.scrollTop = session.inspectorScroll;
    return true;
  }

  function resume() {
    if (!session?.paused) return false;
    session.paused = false;
    session.inspectorScroll = inspector.scrollTop;
    showTool(true);
    const scroller = session.phase === "matching" ? matching : body;
    scroller.scrollTop = session.reviewScroll || 0;
    if (!session.drill && activePhases.includes(session.phase) && session.phase !== "retry-gap") {
      if (isAnalysisMark(currentQuestion().target)) renderCard();
      else highlight(currentQuestion().target);
    }
    if (session.drill) drillPanel.querySelector("h2")?.focus({preventScroll:true});
    syncTimer();
    return true;
  }

  function updatePhase() {
    panel.dataset.phase = session.phase;
    reviewTitle.textContent = session.drill ? "易混词辨析" : session.priority ? "全局优先复习" : "篇内复习";
    if (session.phase !== "answer" && !["confirm","forgot"].includes(session.phase)) prioritySource.hidden = true;
    get("article-review-progress").textContent = !activePhases.includes(session.phase) ? "" :
      session.mode === "quick" ? (session.index+1) + " / " + session.queue.length :
      "已通过 " + session.result.correct + " · 本批待过 " + session.queue.filter(({review})=>!review.passed).length;
    get("review-undo").hidden = !session.undo || Boolean(session.drill);
    footer.hidden = !["confirm","forgot","quick-feedback"].includes(session.phase) &&
      !(session.phase === "answer" && isAnalysisMark(currentQuestion().target));
    updateShortcutHints();
  }

  function shortcutName(choice) {
    if (session.mode === "quick" && /^[0-3]$/.test(choice)) return "keyQuick" + (Number(choice)+1);
    if (session.mode === "quick" && choice === "forgot") return "keyQuickForgot";
    return "key" + choice[0].toUpperCase() + choice.slice(1);
  }
  function updateShortcutHints() {
    for (const hint of panel.querySelectorAll("[data-shortcut]")) {
      const key = readerSettings[hint.dataset.shortcut];
      hint.hidden = !key;
      hint.textContent = reviewKeyLabel(key);
      if (key) hint.parentElement.setAttribute("aria-keyshortcuts",key.startsWith("arrow") ? "Arrow" + key[5].toUpperCase() + key.slice(6) : key);
      else hint.parentElement.removeAttribute("aria-keyshortcuts");
    }
  }
  const option = (key,label) => reviewChoiceButton(label,{
    attribute:"data-answer-choice",value:key,shortcut:shortcutName(String(key)),
  });

  function clearDetailReview() {
    if (!detail) return;
    workspace.removeAttribute("data-detail-review");
    panel.removeAttribute("data-detail-review");
    inspector.insertBefore(reading,panel);
    body.before(timing);
    body.after(footer);
    detailActions.remove();
    reading.hidden = !panel.hidden;
    detailContent.replaceChildren(...detail.previous);
    detailKind.textContent = detail.kind;
    body.hidden = false;
    detail = null;
  }

  function renderDetailRecall(sentence,target) {
    let anchor;
    const newCard = detail?.key !== target.cardKey;
    if (newCard) {
      if (!detail) {
        detail = {previous:[...detailContent.childNodes],kind:detailKind.textContent};
        workspace.dataset.detailReview = "";
        panel.dataset.detailReview = "";
        panel.insertBefore(reading,body);
        body.after(detailActions);
        detailActions.append(timing,footer);
      }
      detail.key = target.cardKey;
      reading.hidden = false;
      body.hidden = true;
      detailKind.textContent = "句子解析";
      updateInspector(renderSentenceAnalysis(sentence),false);
      const block = detailContent.firstElementChild;
      anchor = paintAnalysisTapes(block,sentence,target);
      const collapsed = anchor?.closest("details");
      if (collapsed) collapsed.open = true;
      if (!anchor) {
        // Do not replace a missing anchor with an extracted cue or mask the entire answer.
        const note = document.createElement("p");
        note.className = "muted";
        note.textContent = "这张旧贴纸的位置已变动。可以回到详解重新标记。";
        detailContent.prepend(note);
      }
    } else anchor = detailContent.querySelector("[data-recall-anchor]");
    const covered = session.phase === "answer";
    const block = detailContent.querySelector(".analysis-block");
    block.toggleAttribute("data-covered",covered);
    block.toggleAttribute("inert",covered);
    if (covered) block.setAttribute("aria-hidden","true");
    else block.removeAttribute("aria-hidden");
    footer.innerHTML = covered ? option("remember","记得") + option("forgot","不记得") :
      session.phase === "confirm" ? option("correct","记对了") + option("wrong","记错了") : option("next","下一张");
    if (covered && anchor) footer.firstElementChild.setAttribute("aria-label",target.text + "，记得");
    updateShortcutHints();
    if (newCard) {
      inspector.scrollTop = 0;
      if (anchor) {
        const position = anchor.getBoundingClientRect().top-inspector.getBoundingClientRect().top;
        inspector.scrollTop += position - Math.min(190,inspector.clientHeight*.33);
      }
      clearHighlight();
    }
    footer.firstElementChild.focus({preventScroll:true});
  }

  function renderCard() {
    const {target,options:choices,priority} = currentQuestion();
    if (priority && target.materialId !== material.id && !target.standalone) {
      clearDetailReview();
      clearHighlight();
      showPriorityReviewSource(target.materialId);
    }
    updatePhase();
    prioritySource.hidden = !priority;
    if (priority) {
      const {title,source} = target.standalone ? {title:"关联词计划",source:""} : studyTitle(target.materialId);
      const spread = priority.exam + priority.other;
      const frequency = spread > 0 ? spread + " 篇出现" + (priority.exam ? "（四级 " + priority.exam + " 篇）" : "") : "";
      prioritySource.textContent = [source,title,priority.longOverdue ? "逾期一周以上" : frequency].filter(Boolean).join(" · ");
    }
    const language = targetLanguage(target);
    let heading = '<div class="lookup-heading"><h2 lang="' + esc(language) + '" tabindex="-1">' + esc(target.text) + '</h2>' +
      pronunciationButton(target.text,language) + '</div>';
    let content, actions = "";
    const source = isAnalysisMark(target) && bySentence.get(target.sentence);
    if (source && analysisVisible(source) && session.mode !== "quick") {
      renderDetailRecall(source,target);
      return;
    }
    clearDetailReview();
    if (session.phase === "answer") {
      content = session.mode === "quick" ? choices.map((entry,index) => option(index,entry.zh)).join("") + option("forgot","不记得") :
        option("remember","记得") + option("forgot","不记得");
    } else if (session.phase === "quick-feedback") {
      content = '<ul class="article-review-feedback">' + [...choices].sort((a,b) => Number(Boolean(b.correct))-Number(Boolean(a.correct)))
        .map((item) => '<li data-result="' + (item.correct ? "correct" : choices.indexOf(item) === Number(session.choice) ? "miss" : "other") +
          '"><div><span>' + esc(item.zh) + '</span>' + (item.correct ? '<strong>正确释义</strong>' : '') + '</div><b lang="en">' +
          esc(item.head) + '</b>' + (item.en ? '<span class="article-review-gloss" lang="en">' + esc(item.en) + '</span>' : '') +
          '</li>').join("") + '</ul>';
      actions = option("next","下一张");
    } else {
      const curated = isEnglishLanguage(language) && curatedReviewWords.get(norm(target.text));
      const item = dictionaryEntry(target) || (curated && {head:curated.head,senses:[[curated.pos,curated.zh,curated.en]]});
      const context = target.entry;
      heading = dictionaryHeading(target,item);
      const inContext = context?.meaning ? explanation("usage",target.standalone ? "此义项" : "本文语境",
        '<p><strong>' + esc([context.pos,context.meaning].filter(Boolean).join(" · ")) + '</strong></p>' +
        (context.use ? '<p>' + esc(context.use) + '</p>' : '')) : '';
      content = '<div class="review-detail" role="region" aria-label="释义">' +
        inContext + dictionaryDetails(target,item) + '</div>';
      actions = session.phase === "confirm" ? option("correct","记对了") + option("wrong","记错了") : option("next","下一张");
    }
    const canReport = ["confirm","forgot"].includes(session.phase) && isEnglishLanguage(language) &&
      !target.analysisAnchor && lexicalId(targetLexeme(target));
    body.innerHTML = heading + '<div class="article-review-options">' + content + '</div>' +
      (canReport ? '<button type="button" class="plain confusion-report" data-confusion-open>记混了</button>' : '');
    footer.innerHTML = actions;
    updateShortcutHints();
    body.scrollTop = 0;
    hydrateRelatedWords(body);
    highlight(target);
    body.querySelector("h2").focus({preventScroll:true});
  }

  function applyAttempt(outcome,manual = false) {
    const question = currentQuestion();
    const key = question.target.cardKey;
    const priorResult = {...session.result};
    const review = question.review;
    const correct = outcome === "correct";
    const confirmed = outcome !== "unconfirmed";
    // Only the first graded recall counts for scheduling. Repeating just-seen
    // answers is practice, and extra practice before the due date keeps that date.
    const change = confirmed && !review.checked && reviewDueAt(key) <= Date.now() ?
      gradeRecall(key,correct ? "remembered" : "again") : null;
    const streak = correct ? review.streak+1 : 0;
    const passed = correct && streak >= (review.needsPractice ? 2 : 1);
    question.review = {
      checked:review.checked || confirmed,needsPractice:review.needsPractice || !correct,
      passed,streak,readyAt:passed ? 0 : Date.now()+reviewRetrySpacingMs,
    };
    if (passed) {
      session.seen.add(key);
      session.result.correct++;
    } else if (!confirmed) session.result.skipped++;
    else if (!correct) session.result.again++;
    const priorActivity = noteReviewActivity(question.target.materialId,{key,passed});
    const contribution = manual || session.phase === "confirm" ? studyLog.recordReview(question.target) : null;
    session.undo = {queue:session.queue,index:session.index,result:priorResult,review,change,priorActivity,contribution};
    if (change) markState();
    else renderReviewReminders();
  }

  function respond(choice) {
    if (!session || session.drill || session.pickingConfusion || session.paused || reviewDialogOpen()) return;
    if (deadline !== null && performance.now() >= deadline) {
      if (session.phase === "confirm") { applyAttempt("unconfirmed"); advance(); return; }
      if (session.phase === "answer") choice = "timeout";
    }
    if (session.phase === "confirm" && ["correct","wrong"].includes(choice)) {
      applyAttempt(choice === "correct" ? "correct" : "again");
      advance();
      return;
    }
    if (["forgot","quick-feedback"].includes(session.phase) && choice === "next") { advance(); return; }
    if (session.phase !== "answer") return;
    if (session.mode === "quick") {
      const question = currentQuestion();
      const picked = question.options[Number(choice)];
      if (picked?.correct) session.result.correct++;
      else {
        session.result.again++;
        if (picked) {
          session.result.confusions.push([question.target.text,picked.head]);
          recordReviewConfusion(material.id,question.target.text,picked.head);
        }
      }
      noteReviewActivity(material.id,{key:question.target.cardKey});
      if (choice !== "timeout") studyLog.recordReview(question.target);
      renderReviewReminders();
      session.choice = choice;
      session.phase = "quick-feedback";
      renderCard();
      beginTimer(readerSettings.quickFeedbackSeconds);
    } else if (["remember","forgot","timeout"].includes(choice)) {
      if (choice !== "remember") applyAttempt("again",choice === "forgot");
      session.phase = choice === "remember" ? "confirm" : "forgot";
      renderCard();
      beginTimer(readerSettings.meaningSeconds);
    }
  }

  function presentQuestion() {
    session.phase = "answer";
    session.speakPending = true;
    renderCard();
    beginTimer(session.mode === "quick" ? readerSettings.quickAnswerSeconds : readerSettings.recallSeconds);
  }

  function renderRetryGap() {
    clearDetailReview();
    clearHighlight();
    updatePhase();
    body.innerHTML = '<h2 tabindex="-1">稍后再回想</h2><p class="muted">还有词要再练。过几秒会重新出题。</p>';
    body.scrollTop = 0;
    body.querySelector("h2").focus({preventScroll:true});
  }

  function showDiscrimination(kind) {
    suspendTimer();
    stopReviewSpeech();
    clearDetailReview();
    clearHighlight();
    session.drill=kind;
    reviewTitle.textContent="易混词辨析";
    prioritySource.hidden=true;
    get("review-undo").hidden=true;
    get("article-review-progress").textContent="";
    footer.hidden=time.hidden=meter.hidden=body.hidden=true;
  }

  function startDiscrimination({kind="standalone",questions}={}) {
    questions ??= discriminationQueue();
    if (!questions.length) {
      flash("暂时没有可辨析的词。可从查词结果加入关联词，再来练习。");
      return false;
    }
    showDiscrimination(kind);
    discrimination.start(questions,{kind});
    return true;
  }

  function availableDrills(now,{futureOnly=false,limit=Infinity}={}) {
    if (!readerSettings.insertDiscrimination) return [];
    return discriminationQueue({targets:session.targets,now,dueOnly:!futureOnly,futureOnly,exclude:session.drillSeen,limit});
  }

  function passageTasks(now=Date.now()) {
    const {cards,range,seen}=session;
    const {entries,missing}=reviewCatalog.select(cards,{range,mode:"pending",seen,now});
    return {entries,missing,drills:availableDrills(now)};
  }

  function offerPassageDiscrimination() {
    if (!readerSettings.insertDiscrimination || session.insertedCount>=3) return false;
    const recent=new Set(session.nearWords.map(id=>id.split("|")[0]));
    const question=availableDrills(Date.now()).find(({target,options})=>
      !session.insertedTargets.has(target.id) && options.every(option=>!recent.has(option.word)));
    if (!question) return false;
    session.insertedCount++;
    session.normalAnswers=0;
    session.insertedTargets.add(question.target.id);
    session.drillSeen.add(question.key);
    return startDiscrimination({kind:"inserted",questions:[question]});
  }

  function advance(allowInsert=true) {
    suspendTimer();
    stopReviewSpeech();
    if (allowInsert && readerSettings.insertDiscrimination && session.mode!=="quick" && session.index>=0 &&
        ["confirm","forgot"].includes(session.phase)) {
      const {target}=currentQuestion(), id=targetLexeme(target);
      if (session.smart) {
        if (!session.normalSeenBatch.has(target.cardKey)) {
          session.normalSeenBatch.add(target.cardKey);
          session.normalAnswers++;
        }
        if (id) session.nearWords=[...session.nearWords.filter(old=>old!==id),id].slice(-2);
        if (session.normalAnswers>=3 && offerPassageDiscrimination()) return;
      } else if (id && ++session.normalAnswers>=3 && session.insertedCount<3 && !session.insertedTargets.has(id)) {
        const [question]=discriminationQueue({only:id,dueOnly:true,limit:1});
        if (question) {
          session.normalAnswers=0;
          session.insertedCount++;
          session.insertedTargets.add(id);
          if (startDiscrimination({kind:"inserted",questions:[question]})) return;
        }
      }
    }
    if (session.mode === "quick") {
      if (session.index >= 0) session.seen.add(currentQuestion().target.cardKey);
      if (++session.index < session.queue.length) { presentQuestion(); return; }
    } else {
      const now = Date.now(), count = session.queue.length;
      let delayed = -1;
      for (let step = 1;step <= count;step++) {
        const index = (session.index+step)%count;
        const {review} = session.queue[index];
        if (review.passed) continue;
        if (review.readyAt <= now) { session.index = index; presentQuestion(); return; }
        if (delayed === -1 || review.readyAt < session.queue[delayed].review.readyAt) delayed = index;
      }
      if (delayed !== -1) {
        session.index = delayed;
        session.phase = "retry-gap";
        renderRetryGap();
        beginTimer(Math.max(.001,(currentQuestion().review.readyAt-now)/1000));
        return;
      }
      if (session.smart) {
        if (allowInsert && !session.tailUsed) {
          session.tailUsed=true;
          if (offerPassageDiscrimination()) return;
        }
      } else if (beginBatch()) return;
    }
    if (!session.smart && !session.priority && session.mode === "consolidate" && session.scope === "all" && session.cards.length &&
        session.cards.every(({key}) => session.seen.has(key))) {
      noteReviewActivity(material.id,{full:true});
      renderReviewReminders();
    }
    finishBatch();
  }

  function finishBatch() {
    session.phase="complete";
    clearHighlight();
    time.hidden = meter.hidden = true;
    updatePhase();
    renderCompletion();
    keepRound();
  }

  function renderCompletion() {
    clearDetailReview();
    const {correct,again,skipped,confusions} = session.result;
    if (session.smart) {
      const {entries,drills,missing}=passageTasks();
      const todo=entries.length+drills.length;
      const drill=session.drillResult;
      const drillCount=Object.values(drill).reduce((sum,count)=>sum+count,0);
      body.innerHTML='<h2 tabindex="-1">'+(todo ? "本批复习完成" : "当前待复习已完成")+'</h2>'+
        (session.queue.length ? '<p>普通回想 · 通过 '+correct+' 张'+(again+skipped ? ' · 重试 '+(again+skipped)+' 次' : '')+'</p>' : '')+
        (drillCount ? '<p>易混词辨析 · 正确 '+drill.correct+' · 错误 '+drill.wrong+
          ' · 不确定 '+drill.unsure+' · 跳过 '+drill.skipped+'</p>' : '')+
        (missing ? '<p class="muted">待补释义 '+missing+' 张</p>' : '')+
        '<div class="article-review-links">'+(todo ?
          reviewChoiceButton("继续复习 · 剩余 "+todo+" 项",{
            attribute:"data-article-review-action",value:"continue",shortcut:"keyNext",style:"primary article-review-option",
          }) : '')+
        '<button type="button" class="ghost" data-article-review-action="exit">回到阅读</button></div>';
      updateShortcutHints();
      body.querySelector("h2").focus({preventScroll:true});
      return;
    }
    const quick = session.mode === "quick";
    const details = confusions.length ? '<ul>' + confusions.map(([a,b]) => '<li>' + esc(a) + ' ↔ ' + esc(b) + '</li>').join("") + '</ul>' : "";
    const remainingCards = quick ? candidates(session.mode,session.scope).entries.length : 0;
    const missing = quick ? 0 : candidates(session.mode,session.scope).missing;
    const result = quick ? "记对 " + correct + " · 待巩固 " + again :
      "已通过 " + correct + " 张" + (again+skipped ? " · 重试 " + (again+skipped) + " 次" : "") +
      (missing ? " · 待补释义 " + missing + " 张" : "");
    body.innerHTML = '<h2 tabindex="-1">' + (quick ? "本轮快测完成" : missing ? "可练卡片全部通过" : "本次巩固全部通过") + '</h2><p>' + result +
      '</p>' + details +
      '<div class="article-review-links">' + (remainingCards ?
        '<button type="button" class="primary" data-article-review-action="continue">继续复习 · 剩余 ' + remainingCards + ' 张</button>' :
        '') +
      '<button type="button" class="ghost" data-article-review-action="exit">回到阅读</button></div>';
    body.querySelector("h2").focus({preventScroll:true});
  }

  function candidates(mode,scope) {
    if (session.priority) return {entries:session.priority.filter(({key})=>!session.seen.has(key)),missing:0};
    return reviewCatalog.select(session.cards,{mode,scope,range:session.range,seen:session.seen});
  }

  function setupPassage() {
    session.mode="smart";
    const now=Date.now();
    const {entries,drills,missing}=passageTasks(now);
    const due=entries.filter(({state})=>state==="due").length;
    const canStart=entries.length>0 || drills.length>0;
    const breakdown=['到期 '+due,'新卡 '+(entries.length-due)];
    if (readerSettings.insertDiscrimination) breakdown.push('待辨析 '+drills.length);
    let status="";
    if (!canStart) {
      const scheduled=reviewCatalog.select(session.cards,{range:session.range,mode:"scheduled",now}).entries;
      const [nextDrill]=availableDrills(now,{futureOnly:true,limit:1});
      const next=scheduled.reduce((earliest,{at})=>Math.min(earliest,at),nextDrill?.dueAt || Infinity);
      const note=!session.cards.length ? "双击原文单词，贴上第一张贴纸。" :
        Number.isFinite(next) ? "下一次复习 · "+new Date(next).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}) :
        "当前范围内暂无可复习的项目。";
      status='<p class="muted">'+esc(note)+'</p>';
    }
    body.innerHTML='<h2 tabindex="-1">复习本篇</h2><p>'+breakdown.join(' · ')+'</p>'+
      (missing ? '<p class="muted">待补释义 '+missing+' 张</p>' : '')+status+
      (canStart ? '<button type="button" class="primary" data-article-review-action="start">开始复习</button>' : '');
  }

  function setup() {
    clearDetailReview();
    session.phase = "setup";
    discrimination.clear();
    matching.hidden = true;
    body.hidden = false;
    updatePhase();
    time.hidden = meter.hidden = true;
    if (session.smart) { setupPassage(); return; }
    const {entries,missing} = candidates(session.mode,session.scope);
    const amount = entries.length;
    if (session.priority) {
      body.innerHTML = '<h2 tabindex="-1">全局优先复习</h2><p>'+amount+' 张可练</p>' + (amount ?
        '<button type="button" class="primary" data-article-review-action="start">继续复习</button>' :
        '<p class="muted">当前范围没有待首次复习或已到期的标记。</p>');
      return;
    }
    body.innerHTML='<h2 tabindex="-1">复习本篇</h2><p>'+amount+' 张可练'+
      (missing ? ' · 待补释义 '+missing+' 张' : '')+'</p>'+
      (amount ? '<button type="button" class="primary" data-article-review-action="start">开始复习</button>' :
        '<button type="button" class="ghost" data-article-review-action="exit">回到阅读</button>');
  }

  function start() {
    if (session?.phase !== "setup") return;
    session.undo = null;
    session.result = emptyResult();
    if (session.smart) beginPassageBatch();
    else beginBatch();
  }

  function beginPassageBatch() {
    const now=Date.now(), {entries,drills}=passageTasks(now);
    const cards=takePassageReviewBatch(rankDueReviewCards(entries,now),{
      new:reviewRoundLimit("new"),due:reviewRoundLimit("due"),
    });
    Object.assign(session,{queue:cards.map(({target})=>({target,review:freshReviewState()})),index:-1,
      normalAnswers:0,normalSeenBatch:new Set(),nearWords:[],insertedCount:0,insertedTargets:new Set(),
      tailUsed:false,drillResult:emptyDrillResult()});
    if (cards.length) { advance(false); return; }
    if (!drills.length) { setup(); return; }
    const batch=drills.slice(0,3);
    for (const question of batch) session.drillSeen.add(question.key);
    remaining=0;
    startDiscrimination({kind:"only",questions:batch});
  }

  function beginBatch() {
    const {mode,scope} = session;
    let cards = candidates(mode,scope).entries;
    if (!cards.length) return false;
    if (!session.priority && readerSettings.order === "shuffle") cards = shuffle(cards);
    const limit = reviewRoundLimit(mode);
    if (mode === "quick") {
      const pool = reviewDictionaryPool();
      session.queue = [];
      for (const {target} of cards) {
        const question = makeArticleReviewQuestion(target,pool);
        if (!question) { session.seen.add(target.cardKey); continue; }
        session.queue.push(question);
        if (session.queue.length >= limit) break;
      }
    } else session.queue = cards.slice(0,limit).map(({target,priority})=>({target,priority,review:freshReviewState()}));
    if (!session.queue.length) {
      if (cards.length) {
        setup();
        flash("当前范围暂时凑不出易混选项，可以用普通复习。");
      }
      return false;
    }
    session.index = -1;
    advance();
    return true;
  }

  function open({mode,direct = false,visit = false,priority = null,special=false,matchingOnly=false,returnPage} = {}) {
    if (resume() || session) return;
    cancelLookupSignal();
    flushReadingPosition(true);
    suspendReadingTracking();
    closePeek(true,true);
    selectParagraph(null);
    setAppearanceOpen(false);
    const order = new Map([...bySentencePosition.keys()].map((key,index)=>[key,index]));
    const index = (target) => order.get(target.sentence+":"+target.start) ?? Infinity;
    const smart=!mode && !priority && !special && !matchingOnly;
    const targets = (smart ? [...learningTargets({articleId:material.id})] :
      [...learningTargets()].filter(target=>target.materialId===material.id)).sort((a,b)=>index(a)-index(b));
    const cards = groupCards(targets);
    session = {cards,targets,mode:mode || (smart ? "smart" : "consolidate"),scope:"all",range:readerSettings.reviewRange,
      seen:new Set(),visit,priority,smart,special,matchingOnly,returnPage,
      readerScroll:reader.scrollTop,inspectorScroll:inspector.scrollTop,line:visibleReadingLine(),phase:"setup",
      queue:[],index:-1,drill:false,normalAnswers:0,insertedCount:0,insertedTargets:new Set(),
      normalSeenBatch:new Set(),nearWords:[],drillSeen:new Set(),tailUsed:false,result:emptyResult(),drillResult:emptyDrillResult()};
    showTool(true);
    inspector.scrollTop = 0;
    if (!priority && !matchingOnly && restoreRound(mode)) return;
    if (special) {
      remaining=0;
      if (!startDiscrimination()) exit();
      return;
    }
    if (matchingOnly) { showMatching(); return; }
    setup();
    if (direct) start();
  }

  function openPriority() {
    const priority = priorityReviewCandidates();
    if (!priority.length) { flash("当前没有需要优先复习的标记。"); return; }
    if (openMaterial(priority[0].target.materialId,{visit:true})) open({direct:true,visit:true,priority});
  }

  function close(restoreFocus = false) {
    if (!session) return false;
    suspendTimer();
    stopReviewSpeech();
    keepRound();
    clearHighlight();
    const {readerScroll,inspectorScroll,line,priority} = session;
    session = null;
    discrimination.clear();
    matching.hidden = true;
    body.hidden = false;
    suspendReadingTracking();
    showTool(false);
    if (priority && restoreFocus && visitingSource) {
      openMaterial(readerArticleId);
    } else if (!priority) {
      reader.scrollTop = readerScroll;
      if (readerScroll > 0 || bookCamera.active()) restoreCapturedLine(line);
    }
    if (activeLookup) renderLookup();
    inspector.scrollTop = inspectorScroll;
    if (restoreFocus) get("review-tab").focus({preventScroll:true});
    return true;
  }

  function exit() {
    const {visit,returnPage}=session || {};
    close(true);
    if (returnPage) showPage(returnPage);
    else if (visit && visitingSource) openMaterial(readerArticleId);
  }

  function applySettings() {
    if (!session) return;
    updateShortcutHints();
    if (session.drill) {
      if (!session.smart || discrimination.snapshot().phase!=="answer") return;
      if (!readerSettings.insertDiscrimination && session.range===readerSettings.reviewRange) {
        const inserted=session.drill==="inserted";
        discrimination.clear();
        session.drill=false;
        body.hidden=false;
        if (inserted) advance(false);
        else {
          try { sessionStorage.removeItem(continuationKey()); } catch {}
          setup();
        }
        return;
      }
      if (session.range===readerSettings.reviewRange) return;
      discrimination.clear();
      session.drill=false;
    }
    if (session.range !== readerSettings.reviewRange) {
      if (session.matchingOnly) { showMatching(); return; }
      suspendTimer();
      stopReviewSpeech();
      clearHighlight();
      if (session.priority) session.priority = priorityReviewCandidates();
      else try { sessionStorage.removeItem(continuationKey()); } catch {}
      Object.assign(session,{range:readerSettings.reviewRange,seen:new Set(),drillSeen:new Set(),undo:null});
      setup();
    } else if (session.phase === "setup") setup();
    else if (session.phase === "complete") renderCompletion();
    updateShortcutHints();
  }

  function showMatching() {
    session.phase="matching";
    session.range=readerSettings.reviewRange;
    body.hidden=true;
    matching.hidden=false;
    time.hidden=meter.hidden=true;
    updatePhase();
    if (matchRound.length && matchRound.every(([word])=>reviewWordInRange(word))) drawMatchLines();
    else startMatchRound();
    matching.querySelector("h2").focus();
  }

  panel.addEventListener("click",(event) => {
    const action = event.target.closest("[data-article-review-action]")?.dataset.articleReviewAction;
    if (action === "start") start();
    if (action === "exit") exit();
    if (action === "continue" && session?.phase === "complete") { setup(); start(); }
    if (action === "setup" && session?.phase === "matching") exit();
    if (action === "undo" && session?.undo && !session.drill) {
      const {result,index,queue,review,change,priorActivity,contribution} = session.undo;
      if (!change || undoRecall(change)) {
        const report=discriminationAttempts.get(session.undo.discrimination);
        if (report) discriminationAttempts.set(session.undo.discrimination,{...report,outcome:"void",at:Math.max(Date.now(),report.at+1)});
        queue[index].review = review;
        session.seen.delete(queue[index].target.cardKey);
        Object.assign(session,{result,index,queue,undo:null});
        const sourceId = queue[index].target.materialId;
        if (priorActivity) reviewActivity.set(sourceId,priorActivity);
        else reviewActivity.delete(sourceId);
        studyLog.undoReview(contribution);
        saveReading();
        if (change) markState();
        else renderReviewReminders();
        stopReviewSpeech();
        presentQuestion();
      }
    }
    const choice = event.target.closest("[data-answer-choice]")?.dataset.answerChoice;
    if (choice !== undefined) respond(choice);
  });
  function endConfusionPicker() {
    if (!session?.pickingConfusion) return;
    session.pickingConfusion=false;
    renderCard();
    syncTimer();
  }
  function confirmConfusion(form,id) {
    if (!session?.pickingConfusion) return;
    const target=currentQuestion().target, word=targetLexeme(target);
    const other=lexicalEntry(id);
    if (!other || id===word || (other.word===lexicalEntry(word)?.word && !id.includes("|"))) {
      form.querySelector("[data-confusion-status]").textContent="请选择另一个已收录的单词或用法。";
      return;
    }
    const attempt=saveDiscrimination(word,id,"wrong",{confirmed:true,source:target.materialId});
    session.pickingConfusion=false;
    if (session.phase==="confirm") applyAttempt("again");
    if (session.undo) session.undo.discrimination=attempt;
    flash("已记录「"+target.text+"」容易记成「"+other.word+"」");
    advance();
  }
  body.addEventListener("click",event=>{
    if (event.target.closest("[data-confusion-open]") && ["confirm","forgot"].includes(session?.phase)) {
      suspendTimer();
      session.pickingConfusion=true;
      footer.hidden=true;
      const trigger=event.target.closest("[data-confusion-open]");
      trigger.insertAdjacentHTML("afterend",confusionPickerMarkup(currentQuestion().target));
      trigger.hidden=true;
      body.querySelector("[data-confusion-form] input").focus();
    }
    if (event.target.closest("[data-confusion-cancel]")) endConfusionPicker();
    const item=event.target.closest("[data-confusion-word]");
    if (item) confirmConfusion(item.closest("form"),item.dataset.confusionWord);
  });
  body.addEventListener("submit",event=>{
    if (!event.target.matches("[data-confusion-form]")) return;
    event.preventDefault();
    confirmConfusion(event.target,relatedText(event.target.elements.other.value));
  });
  inspector.addEventListener("keydown",(event) => {
    if (!session || session.paused || document.hidden || reviewDialogOpen() ||
        event.repeat || event.isComposing || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      if (session.pickingConfusion) endConfusionPicker();
      else exit();
      return;
    }
    if (session.pickingConfusion || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.target.closest("input,select,textarea,[contenteditable]")) return;
    const key = reviewShortcut(event.key);
    if (!key) return;
    const undo = get("review-undo");
    if (!session.drill && !undo.hidden && readerSettings.keyUndo === key) {
      event.preventDefault();
      undo.click();
      return;
    }
    if (!session.drill && !activePhases.includes(session.phase) && session.phase!=="complete") return;
    const activeControls=session.drill ? drillPanel : footer.hidden ? body : footer;
    const hint=[...activeControls.querySelectorAll("[data-shortcut]")].find(({dataset})=>readerSettings[dataset.shortcut]===key);
    if (hint) { event.preventDefault(); hint.closest("button").click(); }
  });
  for (const type of ["click","dblclick","keydown"]) {
    reader.addEventListener(type,(event) => {
      if (!session || session.paused || event.target.closest("#book-controls") ||
          (type === "keydown" && !event.target.closest("button,input,select,a,.sentence"))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },true);
  }
  document.addEventListener("visibilitychange",syncTimer);
  window.addEventListener("pagehide",keepRound);
  return {open,openPriority,close,pause,syncTimer,applySettings,align,active:() => Boolean(session && !session.paused)};
}
