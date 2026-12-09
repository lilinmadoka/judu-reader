"use strict";

function decodeWordLearning(rows,{pairs=false}={}) {
  if (!Array.isArray(rows)) return [];
  return rows.slice(-12000).filter(row=>{
    if (!Array.isArray(row) || row.length!==2) return false;
    const [key,value]=row;
    if (typeof key!=="string" || key.length>230 || !value ||
        !Number.isSafeInteger(value.at) || value.at<=0 || typeof value.active!=="boolean") return false;
    if (!pairs) return lexicalId(key) && validReadingMaterialId(value.source);
    return lexicalId(value.target) && lexicalId(value.other) &&
      key===JSON.stringify([value.target,value.other]) && value.target!==value.other;
  });
}

function decodeDiscriminationAttempts(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.slice(-12000).filter(row=>{
    if (!Array.isArray(row) || row.length!==2) return false;
    const [id,event]=row;
    return typeof id==="string" && /^[0-9a-z-]{8,72}$/.test(id) && event &&
      lexicalId(event.target) && lexicalId(event.other) && event.target!==event.other &&
      ["wrong","correct","unsure","void"].includes(event.outcome) && typeof event.confirmed==="boolean" &&
      Number.isSafeInteger(event.at) && event.at>0 &&
      (event.source==="" || validReadingMaterialId(event.source));
  });
}

function mergeWordRecords(current,incoming,compare=(old,next)=>next.at>old.at) {
  const result=new Map(current || []);
  for (const [key,value] of incoming || []) {
    if (!result.has(key) || compare(result.get(key),value)) result.set(key,value);
  }
  return [...result].sort((a,b)=>a[1].at-b[1].at || a[0].localeCompare(b[0])).slice(-12000);
}

function studyLexeme(target) {
  const id=targetLexeme(target);
  return id.includes("|") && !target.standalone && !target.entry?.meaning ? relatedText(target.text) : id;
}

function* learningTargets({articleId,ownedOnly=Boolean(articleId)}={}) {
  const taken=new Set();
  const identity=(lexeme,owner)=>ownedOnly ? owner+"/"+lexeme : lexeme;
  for (const target of marks.values()) {
    if (articleId && target.materialId!==articleId) continue;
    if (!target.analysisAnchor && isEnglishLanguage(targetLanguage(target))) {
      taken.add(identity(studyLexeme(target),target.materialId));
    }
    yield target;
  }
  for (const [id,pin] of wordLearning) {
    if (!pin.active) continue;
    const materialId=getMaterial(pin.source) ? pin.source : sampleId;
    const articleOwner=pin.origin==="article" || (!pin.origin && pin.source!==sampleId) ? pin.source : "";
    if ((ownedOnly && articleOwner!==materialId) || (articleId && materialId!==articleId) ||
        taken.has(identity(id,materialId))) continue;
    const item=lexicalEntry(id);
    if (!item) continue;
    yield {materialId,text:item.word,language:"en",lexeme:id,standalone:true,
      start:0,end:0,cardKey:item.independent ? "义项｜"+id : id,
      entry:item.independent ? {head:item.word,pos:item.pos,meaning:item.zh,use:item.example} : undefined};
  }
}

function personalLexemes() {
  const personal=new Map();
  for (const target of learningTargets()) {
    if (target.analysisAnchor || !isEnglishLanguage(targetLanguage(target))) continue;
    const id=studyLexeme(target);
    if (!id) continue;
    const old=personal.get(id);
    const mastered=Boolean(reviewMemory.get(target.cardKey)?.masteredAt);
    const reviewed=hasReviewedCard(target.cardKey);
    const point=target.sourceText && (!old?.target?.sourceText || reviewed) ? target : old?.target || target;
    personal.set(id,{target:point,mastered:mastered || old?.mastered,reviewed:reviewed || old?.reviewed});
  }
  return personal;
}

function vocabularyStatus(item,personal,now=Date.now()) {
  const record=personal.get(item.id);
  if (record?.mastered) return "已掌握";
  if (record?.reviewed) return reviewDueAt(record.target.cardKey)<=now ? "待复习" : "学习中";
  return record ? "已加入" : "未加入";
}

function changeWordLearning(id,source,active,origin="vocabulary") {
  if (!lexicalEntry(id) || (active && personalLexemes().has(id))) return false;
  const prior=wordLearning.get(id);
  if (Boolean(prior?.active)===active) return false;
  wordLearning.set(id,{source:validReadingMaterialId(source) ? source : sampleId,active,
    origin:origin==="article" && validReadingMaterialId(source) ? "article" : "vocabulary",
    at:Math.max(Date.now(),(prior?.at || 0)+1)});
  saveReading();
  renderReviewReminders();
  return true;
}

function setWordIgnore(target,other,active) {
  if (!lexicalId(target) || !lexicalId(other) || target===other) return;
  const key=JSON.stringify([target,other]);
  wordIgnores.set(key,{target,other,active,at:Math.max(Date.now(),(wordIgnores.get(key)?.at || 0)+1)});
  saveReading();
}

function discriminationPairs(attempts) {
  const pairs=new Map();
  for (const [,event] of [...attempts].sort((a,b)=>a[1].at-b[1].at || a[0].localeCompare(b[0]))) {
    const {target,other,at,outcome,confirmed}=event;
    if (outcome==="void") continue;
    const key=JSON.stringify([target,other]);
    const pair=pairs.get(key) || {key,target,other,wrong:0,right:0,streak:0,lastWrong:0,lastSuccess:0,lastAt:0,due:0};
    pair.lastAt=at;
    if (outcome==="wrong" && confirmed) {
      pair.wrong++;
      pair.streak=0;
      pair.lastSuccess=0;
      pair.lastWrong=at;
      pair.due=at+10*60_000;
    } else if (outcome==="correct") {
      pair.right++;
      if (!pair.lastSuccess || at-pair.lastSuccess>=20*60*60_000) {
        pair.streak++;
        pair.lastSuccess=at;
        pair.due=at+86_400_000*[1,3,7,14,30][Math.min(4,pair.streak-1)];
      }
    } else {
      pair.streak=0;
      pair.lastSuccess=0;
      pair.due=at+30*60_000;
    }
    pairs.set(key,pair);
  }
  return pairs;
}

function discriminationEventId() {
  return globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
}

function saveDiscrimination(target,other,outcome,{confirmed=false,source="",eventId}={}) {
  if (!lexicalId(target) || !lexicalId(other) || target===other) return;
  const key=eventId || discriminationEventId();
  if (discriminationAttempts.has(key)) return key;
  discriminationAttempts.set(key,{target,other,outcome,confirmed,source:validReadingMaterialId(source) ? source : "",at:Date.now()});
  if (discriminationAttempts.size>12000) discriminationAttempts.delete(discriminationAttempts.keys().next().value);
  saveReading();
  return key;
}

function personalizedRelations(target,{personal=personalLexemes(),pairs=discriminationPairs(discriminationAttempts),spelling=true,
  includeIgnored=false,knownSpellings=[]}={}) {
  const id=targetLexeme(target);
  if (!id || target?.analysisAnchor) return [];
  const candidates=new Map([...baseRelations(id)].map(([key,row])=>[key,{...row,types:new Set(row.types)}]));
  function attach(other,type,score) {
    if (other===id) return;
    const item=candidates.get(other) || lexicalEntry(other);
    if (!item) return;
    const row=candidates.get(other) || {...item,types:new Set(),score:0};
    row.types.add(type);
    row.score+=score;
    candidates.set(other,row);
  }
  for (const candidate of knownSpellings) {
    if (candidate===id || Math.abs(candidate.length-id.length)>1) continue;
    const distance=relatedAlignment(id,candidate).distance;
    if (distance<=2) attach(candidate,"spelling",17-distance*4);
  }
  if (spelling) for (const {candidate,distance} of spellingNeighbours(id)) attach(candidate,"spelling",16-distance*5);
  for (const pair of pairs.values()) {
    const other=pair.target===id ? pair.other : pair.other===id ? pair.target : "";
    if (pair.wrong && other) attach(other,"personal",65+Math.min(20,pair.wrong*5)-Math.min(24,pair.streak*8));
  }
  for (const {word,other,count} of reviewConfusions.values()) {
    const left=targetLexeme({text:word}),right=targetLexeme({text:other});
    if (left===id && personal.get(right)?.reviewed) attach(right,"personal",20+Math.min(10,count*2));
  }
  const currentMeaning=lexicalEntry(id)?.zh.split(/[；、]/) || [];
  return [...candidates.values()].map(row=>{
    const learning=personal.get(row.id);
    const ignored=wordIgnores.get(JSON.stringify([id,row.id]))?.active || false;
    const sameMeaning=currentMeaning.includes(row.zh.split(/[；、]/)[0]);
    return {...row,ignored,status:vocabularyStatus(row,personal),
      score:row.score+lexicalExamWeight(row.id)+(learning?.mastered ? 2 : learning ? 7 : 0)-(sameMeaning ? 9 : 0)};
  }).filter(row=>includeIgnored || !row.ignored)
    .sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id));
}

function discriminationTaskKey(target,other) { return JSON.stringify([target,other]); }

function reliableDiscriminationPart(text) {
  return String(text || "").match(/^(?:及物|不及物)?(名词|动词|形容词|副词|介词|连词|代词|数词|冠词|叹词)(?:短语|过去式|过去分词|现在分词|复数|比较级|最高级)?$/)?.[1] || "";
}

function discriminationGlosses(text) {
  return String(text || "").split(/[；;、，,]/).map(word=>word.replace(/[（(][^）)]*[）)]/g,"").trim()).filter(Boolean);
}

function ambiguousDiscriminationChoice(target,other) {
  const part=reliableDiscriminationPart(target.pos);
  const meanings=discriminationGlosses(target.zh);
  const senses=[[other.pos,other.zh]];
  if (!other.independent && typeof offlineEntry==="function") {
    const item=offlineEntry(other.word,other.word);
    senses.push(...(item?.senses || []));
  }
  return senses.some(([pos,zh])=>{
    const candidatePart=reliableDiscriminationPart(pos);
    return (!candidatePart || candidatePart===part) && discriminationGlosses(zh).some(word=>meanings.includes(word));
  });
}

function makeDiscriminationQuestion(target,options,{materialId="",focus="",source="",allowPartner}={}) {
  if (!target) return null;
  const [rule,otherSenses]=Object.hasOwn(contextQuestions,target.id) ? contextQuestions[target.id] : [];
  if (rule) {
    const original=source && rule.test(source) ? source : "";
    const sentence=original || target.example;
    const choices=otherSenses.filter(id=>!wordIgnores.get(discriminationTaskKey(target.id,id))?.active &&
      (!allowPartner || allowPartner(id))).map(lexicalEntry).filter(row=>row && (row.zh!==target.zh || row.pos!==target.pos));
    if (sentence && choices.length && (!focus || choices.some(row=>row.id===focus))) {
      return {type:"context",target,options:[target,...choices],sentence,materialId,original:Boolean(original),
        focus:focus || choices[0].id};
    }
  }
  if (!reliableDiscriminationPart(target.pos)) return null;
  const words=new Set([target.word]), sourceOptions=focus ?
    [...options.filter(row=>row.id===focus),...options.filter(row=>row.id!==focus)] : options;
  const choices=sourceOptions.filter(row=>{
    if (words.has(row.word) || ambiguousDiscriminationChoice(target,row)) return false;
    words.add(row.word);
    return true;
  }).slice(0,3);
  return choices.length && (!focus || choices.some(row=>row.id===focus)) ?
    {type:"reverse",target,options:[target,...choices],materialId,focus:focus || choices[0].id} : null;
}

function discriminationQueue({now=Date.now(),only="",targets,dueOnly=false,futureOnly=false,exclude,
  limit=12}={}) {
  const pairs=discriminationPairs(discriminationAttempts),personal=personalLexemes(), rank=[];
  const scoped=targets && new Map();
  if (scoped) for (const target of targets) {
    if (target.analysisAnchor || !isEnglishLanguage(targetLanguage(target))) continue;
    for (const id of new Set([studyLexeme(target),targetLexeme(target)])) {
      if (!id) continue;
      const old=scoped.get(id);
      const reviewed=studyLexeme(target)===id && hasReviewedCard(target.cardKey);
      const representative=target.sourceText || !old ? target : old.target;
      scoped.set(id,{target:representative,reviewed:reviewed || Boolean(old?.reviewed)});
    }
  }
  if (!scoped) for (const [id,record] of [...personal]) {
    const detected=targetLexeme(record.target);
    if (id!==detected && detected.includes("|") && !personal.has(detected) && wordLearning.get(detected)?.active!==false) {
      personal.set(detected,{...record,reviewed:false});
    }
  }
  if (!scoped) for (const pair of pairs.values()) {
    if (!pair.wrong || personal.has(pair.target) || wordLearning.get(pair.target)?.active===false ||
        (!personal.has(pair.other) && wordLearning.get(pair.other)?.active===false)) continue;
    const entry=lexicalEntry(pair.target);
    if (entry) personal.set(pair.target,{target:{text:entry.word,lexeme:entry.id},reviewed:true});
  }
  const spellings=new Map();
  for (const id of personal.keys()) {
    if (!/^[a-z]{4,19}$/.test(id)) continue;
    for (const key of [id.slice(0,2)+":",":"+id.slice(-2)]) {
      if (!spellings.has(key)) spellings.set(key,[]);
      spellings.get(key).push(id);
    }
  }
  const scope=scoped || personal;
  const ids=only ? [only] : [...scope.keys()];
  for (const id of ids) {
    const entry=lexicalEntry(id), current=scope.get(id);
    if (!entry || !current || !inDiscriminationRange(id)) continue;
    const context=Object.hasOwn(contextQuestions,id);
    const focusTarget={...current.target,lexeme:id};
    const knownSpellings=new Set([...(spellings.get(id.slice(0,2)+":") || []),...(spellings.get(":"+id.slice(-2)) || [])]);
    const allowPartner=other=>inDiscriminationRange(other) && wordLearning.get(other)?.active!==false;
    const partners=personalizedRelations(focusTarget,{personal,pairs,spelling:false,knownSpellings}).filter(row=>
      allowPartner(row.id) && (personal.has(row.id) || row.types.has("personal") ||
        (context && contextQuestions[id][1].includes(row.id))));
    const group=row=>pairs.get(discriminationTaskKey(id,row.id));
    const options=partners.filter(row=>{
      const pair=group(row);
      if (exclude?.has(discriminationTaskKey(id,row.id))) return false;
      if (futureOnly) return Boolean(pair && pair.due>now);
      return !dueOnly || (pair ? pair.due<=now : context || Boolean(current.reviewed && personal.get(row.id)?.reviewed));
    });
    const score=row=>{
      const pair=group(row);
      return row.score+(pair ? (pair.due<=now ? 110 : -90)+pair.wrong*4-Math.min(50,pair.streak*14) : 0);
    };
    options.sort((a,b)=>futureOnly ? group(a).due-group(b).due : score(b)-score(a));
    for (const option of options) {
      const question=makeDiscriminationQuestion(entry,partners,{source:current.target.sourceText,
        materialId:current.target.materialId,focus:option.id,allowPartner});
      if (question) {
        rank.push({question:{...question,key:discriminationTaskKey(id,option.id),dueAt:group(option)?.due || 0},
          score:score(option)});
        break;
      }
    }
  }
  return rank.sort((a,b)=>futureOnly ? a.question.dueAt-b.question.dueAt :
    b.score-a.score || a.question.target.id.localeCompare(b.question.target.id))
    .slice(0,limit).map(({question})=>question);
}

function inDiscriminationRange(id) {
  return reviewWordInRange(id.split("|")[0]) || (id.startsWith("given") && reviewWordInRange("give")) ||
    (id.startsWith("considering|") && reviewWordInRange("consider"));
}

function discriminationOverview(now=Date.now()) {
  const groups=new Map();
  for (const pair of discriminationPairs(discriminationAttempts).values()) {
    if (!pair.wrong || !inDiscriminationRange(pair.target) || !inDiscriminationRange(pair.other)) continue;
    if (wordLearning.get(pair.target)?.active===false || wordLearning.get(pair.other)?.active===false ||
        wordIgnores.get(pair.key)?.active) continue;
    const key=JSON.stringify([pair.target,pair.other].sort());
    groups.set(key,Math.min(pair.due,groups.get(key) ?? Infinity));
  }
  const due=[...groups.values()].filter(at=>at<=now).length;
  return groups.size ? "待辨析 "+due+" 组 · 已记录 "+groups.size+" 组" : "还没有记混记录";
}
