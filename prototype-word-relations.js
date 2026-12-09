"use strict";

const relationLabels = {
  spelling:"形似词", base:"基础词", derived:"派生词", family:"同词族",
  form:"词形变化", usage:"独立用法", origin:"同源词", contrast:"常见易混", personal:"你曾记混",
};

const relatedGlosses = {
  adapt:["动词","适应；改编","adapt to change"], adopt:["动词","采用；收养","adopt a plan"], adept:["形容词","熟练的；擅长的","be adept at drawing"],
  quiet:["形容词","安静的","a quiet room"], quite:["副词","相当；十分","quite different"],
  conscious:["形容词","有意识的；意识到的","be conscious of the risk"], conscience:["名词","良心","a clear conscience"],
  respect:["动词","尊重","respect other people"], respectful:["形容词","恭敬的","a respectful reply"],
  respectable:["形容词","体面的；值得尊敬的","a respectable career"], respective:["形容词","各自的","their respective roles"],
  respectively:["副词","分别地（按前文顺序）","Alice and Ben are 18 and 20, respectively."],
  give:["动词","给予；交给","give someone a hand"], gave:["动词过去式","给予了（give 的过去式）"],
  consider:["动词","考虑；认为","consider a proposal"], considerable:["形容词","相当大的；相当多的","a considerable amount"],
  considerate:["形容词","体贴的；为他人着想的","a considerate neighbour"],
  consideration:["名词","考虑；考量","take the cost into consideration"],
  considerably:["副词","相当大地；显著地","improved considerably"],
  sense:["名词","感觉；意义","a sense of direction"], sensible:["形容词","明智的；合理的","a sensible decision"],
  sensitive:["形容词","敏感的","sensitive to noise"], senseless:["形容词","无意义的；愚蠢的","a senseless argument"],
  economic:["形容词","经济的；与经济有关的","economic growth"], economical:["形容词","节约的；省钱的","an economical car"],
  historic:["形容词","具有历史重要性的","a historic decision"], historical:["形容词","与历史有关的","historical records"],
  affect:["动词","影响","Noise can affect your sleep."], effect:["名词","效果；影响","Noise has an effect on sleep."],
  career:["名词","职业；职业生涯","a career in teaching"], carrier:["名词","承运者；携带者","a mobile carrier"],
  "given|condition":["given","介词","鉴于；考虑到","Given the circumstances, we decided to cancel the meeting."],
  "given|specified":["given","形容词","给定的；特定的","at a given time"],
  "given|participle":["given","动词过去分词","给予；交给（give 的过去分词）","Each child was given a book."],
  "given that":["given that","连词","鉴于……；考虑到……","Given that it was raining, we stayed inside."],
  "considering|condition":["considering","介词","考虑到；鉴于","Considering the weather, we decided to stay home."],
  "considering|participle":["considering","动词现在分词","正在考虑（consider 的现在分词）","We are considering a different route."],
  "issue|topic":["issue","名词","问题；议题","We discussed the issue at the meeting."],
  "issue|publish":["issue","动词","发布；签发","The authorities will issue a warning."],
};

const relationGroups = [
  ["spelling",["adapt","adopt","adept"]],["spelling",["quiet","quite"]],["spelling",["conscious","conscience"]],
  ["contrast",["economic","economical"],"economic 指经济活动，economical 强调节省开支或资源。"],
  ["contrast",["historic","historical"],"historic 强调有历史意义，historical 只说明与历史有关。"],
  ["contrast",["affect","effect"],"常见用法是 affect 作动词，effect 作名词。"],
  ["contrast",["career","carrier"],"career 指职业生涯，carrier 指承运者、运营商或携带者。"],
  ["contrast",["considerable","considerate"],"considerable 说程度或数量大，considerate 说人待人周到。"],
  ["contrast",["respectful","respectable","respective"],"respectful 表现出尊重，respectable 值得尊重，respective 表示各自的。"],
  ["family",["respect","respectful","respectable","respective","respectively"]],
  ["family",["consider","considerable","considerate","consideration","considerably","considering|condition"]],
  ["origin",["sense","sensible","sensitive","senseless"]],
  ["contrast",["sensible","sensitive"],"sensible 指判断明智，sensitive 指容易感知或受影响。"],
  ["usage",["give","given|condition","given|specified","given that"]],
  ["usage",["given|condition","given|specified","given|participle"],"given 可作介词表示「鉴于」，作形容词表示「给定的」，也可作 give 的过去分词。"],
  ["usage",["consider","considering|condition","considering|participle"]],
  ["usage",["issue|topic","issue|publish"],"名词 an issue 是议题，动词 issue a warning 是发布警告。"],
];
const relationEdges = [
  ["respect","respectful"],["respect","respectable"],["respect","respective"],
  ["respective","respectively"],["consider","consideration"],["consider","considerable"],
  ["consider","considerate"],["considerable","considerably"],["sense","senseless"],
].flatMap(([base,derived])=>[[base,derived,"derived"],[derived,base,"base"]]).concat([
  ["give","gave","form"],["give","given|participle","form"],["gave","give","base"],["given|participle","give","base"],
  ["considering|participle","consider","base"],["given|condition","give","form"],
]);

const relatedText = (text) => String(text || "").toLowerCase().replace(/’/g,"'").trim().replace(/\s+/g," ");
const lexicalId = id => typeof id === "string" && /^[a-z][a-z' -]{0,79}(?:\|[a-z][a-z-]{0,31})?$/.test(id);
const lexemeSpec = (id) => Object.hasOwn(relatedGlosses,id) ? relatedGlosses[id] : undefined;
const relatedSenses = {
  given:["given|condition","given|specified","given|participle"],
  considering:["considering|condition","considering|participle"],
  issue:["issue|topic","issue|publish"],
};

const contextQuestions = {
  affect:[/\b(?:can|may|could|might|will|to) affect\b/i,["effect"]],
  effect:[/\b(?:an?|the) (?:\w+ )?effect on\b/i,["affect"]],
  "given|condition":[/\bgiven (?:that\b|(?:the |these |those |his |her |our |their )?(?:circumstances|conditions|situation|limitations|facts|evidence|risks|uncertainty)\b)[^.!?]{1,125}/i,
    ["given|participle","given|specified"]],
  "given|specified":[/\b(?:a|any|the) given (?:time|day|point|period|date|area|value|set|case|temperature|moment)\b/i,
    ["given|condition","given|participle"]],
  "given|participle":[/\b(?:was|were|is|are|been|being|have|has|had) (?:already )?given (?!the circumstances\b)[a-z]/i,
    ["given|condition","given|specified"]],
  "considering|condition":[/^\s*considering (?:the |these |those |his |her |their )?(?:weather|circumstances|situation|conditions|risks)\b[^.!?]{0,100},/i,
    ["considering|participle"]],
  "considering|participle":[/\b(?:was|were|is|are|am|be|been) considering /i,["considering|condition"]],
  "issue|topic":[/\b(?:discussed|raised|addressed|resolved) (?:an?|the|this|that) issue\b/i,["issue|publish"]],
  "issue|publish":[/\b(?:will|can|may|must|shall|to) issue (?:an?|the) (?:warning|report|notice|statement|permit|ticket)\b/i,
    ["issue|topic"]],
};

function lexicalEntry(id) {
  if (!lexicalId(id)) return null;
  const spec = lexemeSpec(id);
  if (spec) {
    const [word,pos,zh,example] = id.includes("|") || id.includes(" ") ? spec : [id,...spec];
    return {id,word,pos,zh,example:example || "",independent:id.includes("|")};
  }
  if (id.includes("|")) return null;
  const entry = typeof dictionary === "undefined" ? null :
    dictionary.words[dictionary.wordForms[id]] || dictionary.phrases[dictionary.phraseForms[id]];
  const item = entry || offlineEntry(id,id);
  const sense = item?.senses.find(([pos,zh])=>pos && /\p{Script=Han}/u.test(zh) &&
    !/^(?:缩写|词形)$/.test(pos));
  return sense ? {id,word:id,pos:sense[0],zh:shortGloss(sense[1]),example:sense[3] || ""} : null;
}

function targetLexeme(target) {
  const word = relatedText(target?.text);
  if (target?.lexeme) return target.lexeme;
  if (!lexicalId(word)) return "";
  if (Object.hasOwn(relatedSenses,word)) {
    const sense=target.entry?.meaning || "", text=target.sourceText || "";
    const token=Number.isInteger(target.start) && text ? tokensFor(text,"en")[target.start] : null;
    for (const id of relatedSenses[word]) {
      if (sense && lexicalEntry(id)?.zh.split(/[；（]/)[0]===sense.trim()) return id;
      const evidence=contextQuestions[id][0].exec(text);
      if (evidence && (!token || (token.char>=evidence.index && token.char+token.text.length<=evidence.index+evidence[0].length))) return id;
    }
    return word;
  }
  if (word === "gave") return "give";
  const forms = typeof OFFLINE_DICTIONARY === "undefined" ? [] : OFFLINE_DICTIONARY.variants[word] || [];
  const direct = typeof OFFLINE_DICTIONARY === "undefined" ? false : Object.hasOwn(OFFLINE_DICTIONARY.entries,word);
  // A direct entry might mean more than the inflected use. Preserve it unless a source establishes the use.
  return !direct && forms.length === 1 ? forms[0][0] : word;
}

function relatedAlignment(first,second) {
  const a=[...first],b=[...second];
  const matrix=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for (let i=0;i<=a.length;i++) matrix[i][0]=i;
  for (let j=0;j<=b.length;j++) matrix[0][j]=j;
  for (let i=1;i<=a.length;i++) for (let j=1;j<=b.length;j++) {
    matrix[i][j]=Math.min(matrix[i-1][j]+1,matrix[i][j-1]+1,matrix[i-1][j-1]+Number(a[i-1]!==b[j-1]));
  }
  const changes=[new Set(),new Set()];
  let i=a.length,j=b.length;
  while (i || j) {
    if (i && j && a[i-1]===b[j-1]) { i--; j--; continue; }
    if (i && j && matrix[i][j]===matrix[i-1][j-1]+1) { changes[0].add(--i); changes[1].add(--j); }
    else if (i && matrix[i][j]===matrix[i-1][j]+1) changes[0].add(--i);
    else changes[1].add(--j);
  }
  return {distance:matrix[a.length][b.length],changes};
}

const relationCache = new Map(), relationSpellCache = new Map();
let relationSpellIndex;
function spellingNeighbours(word) {
  if (!/^[a-z]{4,19}$/.test(word)) return [];
  if (relationSpellCache.has(word)) return relationSpellCache.get(word);
  // Index only compact prefixes/suffixes once. Lookups use a small filtered bucket and run locally.
  if (!relationSpellIndex) {
    relationSpellIndex=new Map();
    const heads=typeof OFFLINE_DICTIONARY === "undefined" ? [] : Object.keys(OFFLINE_DICTIONARY.entries);
    for (const head of heads) {
      if (!/^[a-z]{4,19}$/.test(head)) continue;
      for (const key of [head.slice(0,2)+":",":"+head.slice(-2)]) {
        if (!relationSpellIndex.has(key)) relationSpellIndex.set(key,[]);
        relationSpellIndex.get(key).push(head);
      }
    }
  }
  const pool=new Set([...(relationSpellIndex.get(word.slice(0,2)+":") || []),
    ...(relationSpellIndex.get(":"+word.slice(-2)) || [])]);
  const matches=[];
  for (const candidate of pool) {
    if (candidate===word || Math.abs(candidate.length-word.length)>1 || targetLexeme({text:candidate})===word) continue;
    const {distance}=relatedAlignment(word,candidate);
    const entry=distance<=2 ? lexicalEntry(candidate) : null;
    if (entry) matches.push({candidate,distance});
  }
  matches.sort((a,b)=>a.distance-b.distance || lexicalExamWeight(b.candidate)-lexicalExamWeight(a.candidate) ||
    a.candidate.localeCompare(b.candidate));
  const best=matches.slice(0,12);
  if (relationSpellCache.size>160) relationSpellCache.clear();
  relationSpellCache.set(word,best);
  return best;
}

function lexicalExamWeight(id) {
  const word=id.split("|")[0];
  return (typeof CET4_WORDS !== "undefined" && CET4_WORDS.has(word) ? 4 : 0) +
    (typeof CET6_WORDS !== "undefined" && CET6_WORDS.has(word) ? 2 : 0);
}

function baseRelations(id) {
  if (relationCache.has(id)) return relationCache.get(id);
  const word=id.split("|")[0];
  const ids=new Set([id]);
  if (!id.includes("|")) for (const sense of Object.hasOwn(relatedSenses,word) ? relatedSenses[word] : []) ids.add(sense);
  const list=new Map();
  function add(other,type,score,note) {
    if (other===id || !lexicalId(other)) return;
    const entry=lexicalEntry(other);
    if (!entry) return;
    const previous=list.get(other) || {...entry,types:new Set(),score:0,note:""};
    if (!previous.types.has(type)) previous.score+=score;
    previous.types.add(type);
    previous.note ||= note || "";
    list.set(other,previous);
  }
  for (const [type,members,note] of relationGroups) {
    if (members.some(member=>ids.has(member))) for (const other of members) add(other,type,type==="usage" ? 45 : 34,note);
  }
  for (const [from,to,type] of relationEdges) if (ids.has(from)) add(to,type,type==="form" ? 5 : 24);
  for (const [other,type] of familyLinks(word)) add(other,type==="base" ? "base" : "family",type==="opposite" ? 8 : 16);
  if (typeof confusableWords !== "undefined") {
    for (const [a,b] of Object.entries(confusableWords)) {
      if (a===word) add(b,"contrast",40);
      if (b===word) add(a,"contrast",40);
    }
  }
  if (relationCache.size>160) relationCache.clear();
  relationCache.set(id,list);
  return list;
}
