"use strict";

function readingSnapshot() {
  return learningState.snapshot(readerArticleId || material.id);
}
function saveReading() {
  try { learningState.save(readerArticleId || material.id); }
  catch { flash("浏览器暂时无法保存学习记录，这次的改动只在当前窗口有效。"); }
}
const progressLabels = {unread:"未开始",reading:"精读中",complete:"已精读"};
const passages = new Set();
const schedule = {
  again: { label: "待巩固" },
  hinted: { label: "看提示才想起" },
  remembered: { label: "直接想起" },
};
function wordSpanKey(target) { return [target.materialId,target.sentence,target.start,target.end].join(":"); }
function markKey(target) { return wordSpanKey(target) + (target.contextual ? ":context:" + target.cardKey : ""); }

const sampleMaterial = JSON.parse(document.getElementById("material").textContent);
const dictionary = JSON.parse(document.getElementById("dictionary-data").textContent);
let catalogue = paperCatalogue(), material;
const get = (id) => document.getElementById(id);
const norm = (s) => s.toLowerCase().replace(/[’]/g, "'").trim().replace(/\s+/g, " ");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const wordPattern = /\p{L}+(?:[’'-]\p{L}+)*|\d+(?:\p{L}+)?/gu;
const blankPattern = /___(\d+)___/g;
const byWord = new Map(), byParagraph = new Map(), bySentence = new Map(), bySentencePosition = new Map();
const readingOrder = new Map();
let customDictionary = new Map();
let drawTapeLayer, drawQuestionTape;
let picking = null, activeLookup = null, completed = false;
let lookupWords = [], inspectedSentence = null, inspectedChunk = null;
let readingPointer = null, selectionGesture = false, skipPairedDoubleClick = false;
let toastTimer;

function displaySentence(sentence) { return sentence.displayEn || sentence.en; }
const readerSegmenters = new Map();
function tokensFor(text,language = "en") {
  const stripped = text.replace(blankPattern,(blank) => " ".repeat(blank.length));
  if (!isEnglishLanguage(language) && typeof Intl.Segmenter === "function") {
    if (!readerSegmenters.has(language)) readerSegmenters.set(language,new Intl.Segmenter(language,{granularity:"word"}));
    return [...readerSegmenters.get(language).segment(stripped)].filter(({isWordLike}) => isWordLike)
      .map(({segment,index}) => ({text:segment,char:index}));
  }
  return [...stripped.matchAll(wordPattern)].map((m) => ({text:m[0],char:m.index}));
}
function renderText(text) {
  return esc(text).replace(blankPattern,'<span class="blank">($1)</span>');
}
function renderMaterial(id) {
  const next = getMaterial(id);
  if (!next) return false;
  suspendReadingTracking();
  folios.unmount();
  material = next;
  customDictionary = importedDictionary(next);
  picking = null;
  closePeek(true,true);
  setLookup(null);
  setInspectedSentence(null);
  readingPointer = null; selectionGesture = false; skipPairedDoubleClick = false;
  byWord.clear(); byParagraph.clear(); bySentence.clear(); bySentencePosition.clear();
  readingOrder.clear();
  passages.clear();
  const english = isEnglishLanguage(material.language);
  const knownExpressions = [...(english ? Object.keys(dictionary.phraseForms) : []),...customDictionary.keys()]
    .filter((form) => tokensFor(form,material.language).length > 1).map((form) => [form,undefined]);
  for (const sentence of material.sentences) {
    const display = displaySentence(sentence);
    const words = tokensFor(display,material.language);
    const item = {...sentence,display,words,context:sentence.phrases || [],phrases:[]};
    readingOrder.set(sentence.id,readingOrder.size);
    bySentence.set(sentence.id,item);
    if (!byParagraph.has(item.paragraph)) byParagraph.set(item.paragraph,[]);
    byParagraph.get(item.paragraph).push(item);
    const wordKeys = words.map((word) => norm(word.text));
    const context = item.context.map((phrase) => [phrase.text,{
      head:phrase.text,meaning:phrase.meaning,use:phrase.explanation,sense:phrase.sense,
    }]);
    for (const [form,entry] of [...Object.entries(material.phrases || {}),...context,...knownExpressions]) {
      const parts = tokensFor(form,material.language).map(({text}) => norm(text));
      if (!parts.length) continue;
      for (let i = 0; i <= words.length - parts.length; i++) {
        if (parts.every((part,j) => part === wordKeys[i+j]) &&
            !display.slice(words[i].char,words[i+parts.length-1].char).includes("___") &&
            !item.phrases.some((p) => p.start === i && p.end === i + parts.length - 1)) {
          item.phrases.push({start:i,end:i+parts.length-1,entry});
        }
      }
    }
    item.phrases.sort((a,b) => (b.end-b.start)-(a.end-a.start));
  }
  const {label,title,first,last} = material.info;
  get("paper-meta").textContent = first ? material.exam + " · " + label + " · " + first + "–" + last :
    [languageLabel(material.language),material.paper.category || label].join(" · ");
  const heading = get("paper-title");
  heading.textContent = material.englishTitle || (material.key === "reading" ? material.exam : title);
  heading.lang = material.englishTitle ? material.language : "zh-CN";
  heading.dir = "auto";
  get("go-questions").hidden = !material.questions.length;
  get("reader").querySelector(".paper").toggleAttribute("data-has-questions",Boolean(material.questions.length));
  get("passage").innerHTML = '<div class="tape-layer" aria-hidden="true"></div>' +
    [...byParagraph].map(([number,sentences]) => renderParagraph(number,sentences)).join("");
  drawTapeLayer = createTapeLayer(get("passage").firstElementChild);
  renderQuestions();
  for (const el of get("reader").querySelectorAll("[data-token]")) bySentencePosition.set(el.dataset.token,el);
  renderArticleProgress();
  const source = get("source");
  source.textContent = material.sourceNote || "篇目来源　" + material.exam + " · " + label;
  if (material.verificationNotes.length) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "待核对项（" + material.verificationNotes.length + "）";
    details.append(summary);
    for (const note of material.verificationNotes) {
      const line = document.createElement("div");
      line.textContent = note;
      details.append(line);
    }
    source.append(details);
  }
  get("inspect-kind").textContent = "";
  updateInspector('<p class="muted">' + (material.sourceOnly ?
    "本篇已收录原题，逐句讲解待补。仍可查词和标记生词。" :
    "点正文中的单词查看常用义。想拆一句时，点段落右侧的「选句」。") + '</p>',false);
  get("inspector").scrollTop = 0;
  completed = finished.has(id);
  updateCompleted();
  if (folioInput.checked) folios.mount(id);
  bookCamera.reset();
  markState();
  refreshTapes();
  get("reader").scrollTop = 0;
  readingActivity.observe();
  refreshReadingBookmark();
  return true;
}

function renderWordSentence(sentence) {
  let pos = 0;
  const pieces = [];
  sentence.words.forEach((word, index) => {
    const key = sentence.id + ":" + index;
    pieces.push(renderText(sentence.display.slice(pos, word.char)));
    pieces.push('<span class="word" data-token="' + key + '">' + esc(word.text) + '</span>');
    byWord.set(key,{sentence:sentence.id, index});
    pos = word.char + word.text.length;
  });
  return pieces.join("") + renderText(sentence.display.slice(pos));
}
function renderParagraph(number,sentences) {
  const label = sentences[0].paragraphLabel;
  const sectionName = label ? label + " 段" : "第 " + number + " 段";
  const hasTranslation = sentences.every((s) => s.literal || s.zh);
  const hasLiteral = hasTranslation && sentences.every((s) => s.literal);
  const translation = hasLiteral ? "直译" : "译文";
  return '<section class="paragraph" data-paragraph="' + number + '" aria-label="' + esc(sectionName) + '">' +
    '<div class="para-actions">' + (material.sourceOnly ? '' :
      '<button type="button" data-pick="' + number + '" aria-label="' + esc(sectionName) + '选句" aria-pressed="false">选句</button>') +
    '<button class="resume-pin" type="button" data-bookmark="' + number + '" aria-label="' + esc(sectionName) +
    ' · 停在这里" title="停在这里"></button>' +
    (hasTranslation ? '<button type="button" data-translate="' + number + '" aria-label="展开' + esc(sectionName) + translation +
      '" aria-controls="passage-translation-' + number + '" aria-expanded="false" hidden>' + translation + '</button>' : '') + '</div>' +
    '<p class="english" dir="auto" lang="' + esc(material.language) + '">' + (label ? '<b>' + esc(label) + ') </b>' : '') +
    sentences.map((s) => '<span class="sentence" data-sentence="' + s.id + '">' + renderWordSentence(s) + '</span>').join(" ") + '</p>' +
    (hasTranslation ? '<div class="paragraph-translation" id="passage-translation-' + number + '" data-translated="' + number +
      '" hidden><span class="caption">' + esc(sectionName) + (hasLiteral ? "直译" : "参考译文") + '</span><p>' + sentences.map((s) => esc(s.literal || s.zh)).join("") + '</p></div>' : '') +
    '</section>';
}
function renderQuestions() {
  const {first,last} = material.info;
  const bank = material.wordBank?.length ? '<div class="word-bank" lang="en">' + material.wordBank.map(({letter,word}) =>
    '<span>' + esc(letter) + ') ' + questionText("bank-" + letter,word) + '</span>').join("") + '</div>' : "";
  const answered = choices.get(material.id) || {};
  const heading = material.questions.length ? '<h2 id="question-start" tabindex="-1">' +
    (first ? 'Questions ' + first + '–' + last : '阅读练习') + '</h2>' : "";
  get("questions").innerHTML = '<div class="tape-layer" aria-hidden="true"></div>' + heading + bank + material.questions.map((q) => {
    const pick = answered[q.id];
    let options;
    if (q.kind === "text") {
      options = '<input type="text" class="choice-select" data-question="' + q.id + '" maxlength="200" autocomplete="off" aria-label="第 ' +
        q.id + ' 题作答" value="' + esc(pick || "") + '">';
    } else if (["c1","c2","reading"].includes(material.key)) {
      options = q.options.map(([key,en]) => '<div class="question-choice"><label><input type="radio" data-question="' + q.id +
        '" name="q' + q.id + '" value="' + esc(key) + '" aria-label="' + esc(key + ") " + en) + '"' +
        (key === pick ? " checked" : "") + '> <span aria-hidden="true">' + esc(key) + ')</span></label>' +
        questionText("q-" + q.id + "-" + key,en) + '</div>').join("");
    } else {
      options = '<select class="choice-select" data-question="' + q.id + '" aria-label="第 ' + q.id + ' 题作答"><option value="">请选择</option>' +
        q.options.map(([key,en]) => '<option value="' + esc(key) + '"' + (key === pick ? " selected" : "") + '>' +
          esc(key) + (material.key === "a" ? ') ' + esc(en) : "") + '</option>').join("") + '</select>';
    }
    const translations = ["c1","c2","reading"].includes(material.key) ?
      q.options.filter(([, , zh]) => zh).map(([key, , zh]) => '<li>' + esc(key + ") " + zh) + '</li>').join("") : "";
    const translation = q.zh || translations ? '<details class="question-translation" lang="zh-CN">' +
      '<summary aria-label="第 ' + q.id + ' 题译文">题目译文</summary>' + (q.zh ? '<p>' + esc(q.zh) + '</p>' : "") +
      (translations ? '<ul>' + translations + '</ul>' : "") + '</details>' : "";
    return '<fieldset class="question" lang="' + esc(material.language) + '"><legend>' + q.id + '. ' + questionText("q-" + q.id,q.prompt) + '</legend>' +
      options + translation +
      '<div data-answer hidden><button type="button" class="ghost question-inspect" lang="zh-CN" aria-controls="inspector" data-question-note="' +
      q.id + '" aria-label="在详解栏查看第 ' + q.id + ' 题">看本题详解</button>' +
      '<p class="reference" lang="zh-CN">' + (q.answer ? '参考答案 ' + esc(q.answer) : '未附参考答案') + '</p>' +
      (q.explanation ? '<p class="question-note" lang="zh-CN">' + esc(q.explanation) + '</p>' : '') + '</div></fieldset>';
  }).join("") + '<div class="finish"><button class="primary" id="finish-below">本篇做完</button>' +
    '<button class="ghost" type="button" id="close-read-toggle"></button>' +
    '<button class="plain" id="back-article">回到文章 ↑</button><p class="muted" id="finish-note"></p></div>';
  get("finish-below").onclick = finishPassage;
  drawQuestionTape = createTapeLayer(get("questions").firstElementChild);
  get("close-read-toggle").onclick = toggleCloseRead;
  get("back-article").onclick = () => {
    flushReadingPosition();
    suspendReadingTracking();
    backToArticle();
  };
}

function questionText(id,text) {
  const sentence = {id,display:text,en:text,words:tokensFor(text,material.language),phrases:[],context:[]};
  bySentence.set(id,sentence);
  return '<span class="sentence" data-sentence="' + esc(id) + '">' + renderWordSentence(sentence) + '</span>';
}

function flash(message) {
  clearTimeout(toastTimer);
  const toast = get("toast");
  const opacity = toast.hidden ? 0 : getComputedStyle(toast).opacity;
  toast.textContent = message;
  toast.hidden = false;
  playEffect(toast,[{opacity},{opacity:1}],{duration:125});
  toastTimer = setTimeout(() => playEffect(toast,[{opacity:1},{opacity:0}],{
    duration:140,after:() => {toast.hidden = true;},
  }),2200);
}
let peekTimer, peekAnchor, peekContents;
function closePeek(immediate = false, clearDock = true) {
  clearTimeout(peekTimer);
  peekAnchor = null;
  if (clearDock) get("peek-dock").hidden = true;
  const peek = get("peek");
  if (immediate || reduceMotion.matches) {
    stopEffect(peek);
    peek.hidden = true;
    delete peek.dataset.hiding;
  } else if (!peek.hidden && !peek.dataset.hiding) {
    const {opacity,transform} = getComputedStyle(peek);
    peek.dataset.hiding = "true";
    playEffect(peek,[{opacity,transform},{opacity:0,transform:"translateY(-2px) scale(.99)"}],{
      duration:110,after:() => {peek.hidden = true; delete peek.dataset.hiding;},
    });
  }
}
function peekCoversText(peek,pane) {
  const block = peekAnchor.commonAncestorContainer?.parentElement || peekAnchor;
  const paragraph = block.closest?.(".paragraph,.folio-exercises,.questions");
  if (!paragraph) return false;
  const bounds = peek.getBoundingClientRect();
  const textRange = document.createRange();
  const inLine = piece => piece.width>0 && piece.height>0 &&
    piece.left<bounds.right && piece.right>bounds.left && piece.top<bounds.bottom && piece.bottom>bounds.top &&
    piece.top<pane.bottom && piece.bottom>pane.top;
  return [paragraph,paragraph.nextElementSibling].some(node => {
    if (!node) return false;
    const text = node.querySelector(".english") || node;
    if (!inLine(text.getBoundingClientRect())) return false;
    const lines = document.createTreeWalker(text,NodeFilter.SHOW_TEXT);
    for (let part = lines.nextNode(); part; part = lines.nextNode()) {
      if (!part.data.trim()) continue;
      textRange.selectNodeContents(part);
      if ([...textRange.getClientRects()].some(inLine)) return true;
    }
    return false;
  });
}
function placePeek(animate = false) {
  if (!peekAnchor) return;
  const peek = get("peek");
  const dock = get("peek-dock");
  const rect = [...peekAnchor.getClientRects()].filter((box) => box.width > 0).at(-1);
  const pane = get("reader").getBoundingClientRect();
  if (!rect || rect.bottom <= pane.top || rect.top >= pane.bottom) {
    closePeek(true);
    return;
  }
  delete peek.dataset.hiding;
  stopEffect(peek);
  peek.hidden = false;
  peek.style.maxWidth = Math.min(340,Math.max(1,pane.width - 16))+"px";
  const top = rect.bottom + 8;
  const room = Math.min(window.innerHeight,pane.bottom) - 8 - top;
  for (const compact of [false,true]) {
    peek.toggleAttribute("data-compact",compact);
    peek.innerHTML = peekContents;
    peek.style.left = pane.left + 8 + "px";
    if (room < peek.offsetHeight || peek.scrollWidth > peek.clientWidth + 1) continue;
    const width = peek.offsetWidth;
    const left = Math.max(pane.left + 8, Math.min(rect.left, pane.right - width - 8));
    const nub = Math.max(8,Math.min(width-8,rect.left+rect.width/2-left));
    peek.style.setProperty("--peek-nub",nub+"px");
    Object.assign(peek.style,{left:left+"px",top:top+"px"});
    if (peekCoversText(peek,pane)) continue;
    dock.hidden = true;
    if (animate) playEffect(peek,[{opacity:.83,transform:"translateY(-3px) scale(.97)"},
      {opacity:1,transform:"none"}],{duration:165});
    return;
  }
  peek.hidden = true;
  dock.innerHTML = peekContents;
  dock.hidden = false;
  if (animate) smoothIn(dock,{distance:0,opacity:.7,duration:150});
}
function showPeek(target, anchor, view) {
  const senses = view.peek.map(({label,meaning}) =>
    '<span class="peek-sense"><span class="peek-pos">' + esc(label) + '</span> ' + esc(meaning) + '</span>');
  const head = '<b lang="' + esc(view.language) + '">' + esc(view.head) + "</b>" +
    (norm(target.text)!==norm(view.head) ? '<small lang="'+esc(view.language)+'">'+esc(target.text)+'</small>' : '');
  const summary = content => '<span class="peek-heading">' + head +
    (senses.length ? '<span class="peek-kind">常用义</span>' : "") + '</span>' +
    '<span class="peek-senses">' + (content || "本地词表暂无收录") + '</span>';
  peekContents = summary(senses.join(""));
  peekAnchor = anchor;
  placePeek(true);
  clearTimeout(peekTimer);
  if (peekAnchor) peekTimer = setTimeout(() => {
    const dock = get("peek-dock");
    closePeek(false,dock.hidden || !get("inspector").matches(":hover,:focus-within"));
  },senses.length>1 ? 4400 : 3100);
}
function makeTarget(sentence, start, end, entry) {
  const first = sentence.words[start], last = sentence.words[end];
  const text = sentence.display.slice(first.char, last.char + last.text.length);
  const language = material.language;
  const cue = entry?.sense || (entry?.meaning ? norm(entry.head)+"｜"+entry.meaning : norm(text));
  return {materialId:material.id,sentence:sentence.id,sourceText:sentence.display,start,end,entry,text,language,
    cardKey:isEnglishLanguage(language) ? cue : language+"｜"+cue};
}
function wordTarget(sentence, index, contextual = false) {
  if (!contextual) return makeTarget(sentence,index,index);
  const key = norm(sentence.words[index].text);
  const single = sentence.phrases.find((phrase) => phrase.start === index && phrase.end === index);
  const entry = material.occurrenceOverrides?.[sentence.id]?.[index] ||
    material.overrides?.[sentence.id]?.[key] || (Object.hasOwn(material.words || {},key) && material.words[key]) ||
    single?.entry;
  return makeTarget(sentence,index,index,entry);
}
function dictionaryEntry(target) {
  const form = norm(target.text);
  if (isEnglishLanguage(targetLanguage(target)) && (target.standalone || Object.hasOwn(relatedSenses,form) || form === "given that")) {
    const senses = target.standalone && target.lexeme?.includes("|") ? [target.lexeme] : relatedSenses[form] || [form];
    const verified = senses.map(lexicalEntry).filter(Boolean);
    const normal = offlineEntry(target.text,form);
    if (verified.length) return {...normal,head:target.text,localSenseCount:verified.length,senses:[...verified.map(row=>[row.pos,row.zh,"",row.example]),
      ...(!target.lexeme?.includes("|") ? (normal?.senses || []).filter(([,zh])=>!verified.some(row=>row.zh===zh)) : [])]};
  }
  const local = (target.materialId === material.id ? customDictionary : importedDictionary(getMaterial(target.materialId))).get(form);
  if (!isEnglishLanguage(targetLanguage(target))) return local || null;
  // Imported common glossaries are separate from the explanations of protected occurrences.
  if (local && target.materialId.endsWith(":reading")) return local;
  if (target.start !== target.end) return dictionary.phrases[dictionary.phraseForms[form]] || local || offlineEntry(target.text,form);
  if (target.text === "US") return {head:"US",senses:[["缩写","美国","short for the United States",""]]};
  if (/^\d+$/.test(form)) return {head:target.text,senses:[["数词","数字 " + target.text,"a numeral",""]]};
  return dictionary.words[dictionary.wordForms[form]] || local || offlineEntry(target.text,form);
}
function lookupPresentation(target,item) {
  const form = norm(target.text);
  const language = targetLanguage(target);
  const english = isEnglishLanguage(language);
  const glossary = (target.materialId===material.id ? customDictionary : importedDictionary(getMaterial(target.materialId))).get(form);
  const source = item?.offline ? "ECDICT" : glossary===item ? "资料词汇表" : "句读词条";
  const curatedCount = item?.localSenseCount || 0;
  const main = curatedCount ? {...item,senses:item.senses.slice(0,curatedCount)} : item;
  const supplemental = curatedCount ? {senses:item.senses.slice(curatedCount)}
    : item && english && !item.offline && !target.lexeme?.includes("|") && target.start===target.end
      ? offlineEntry(target.text,form) : null;
  return dictionaryLookupView(main,{surface:target.text,language,source,supplemental});
}
function findCompanion(target) {
  const sentence = bySentence.get(target.sentence);
  if (target.start !== target.end) return null;
  for (const {start,end,entry} of sentence.phrases) {
    if (start === end || start > target.start || end < target.end) continue;
    const phrase = makeTarget(sentence,start,end,entry);
    if (dictionaryEntry(phrase)) return phrase;
  }
  for (let length = 5; length >= 2; length--) {
    for (let start = Math.max(0,target.end-length+1); start <= target.start; start++) {
      const end = start + length - 1;
      if (end >= sentence.words.length) continue;
      const phrase = makeTarget(sentence,start,end);
      if (hasOnlyWordGaps(phrase.text) && dictionaryEntry(phrase)) return phrase;
    }
  }
  return null;
}
function hasOnlyWordGaps(text) {
  return !text.replace(wordPattern,"").trim();
}
function memoryFor(cardKey) {
  return ratings.get(cardKey) || reviewMemory.get(cardKey)?.history.at(-1)?.[1] || "queued";
}
function memoryTag(state) {
  return '<span class="memory-tag" data-memory="' + state + '">' +
    esc(schedule[state]?.label || "待复习") + "</span>";
}
function passageProgress(id) {
  return closeReadPassages.has(id) ? "complete" : startedPassages.has(id) ? "reading" : "unread";
}
function renderArticleProgress() {
  const progress = passageProgress(material.id);
  const label = get("article-progress");
  label.dataset.progress = progress;
  label.textContent = progressLabels[progress];
  const button = get("close-read-toggle");
  button.textContent = progress === "complete" ? "撤回已精读" : "标为已精读";
  button.setAttribute("aria-pressed",String(progress === "complete"));
}
function startCurrentPassage(persist = true) {
  if (startedPassages.has(material.id)) return;
  startedPassages.add(material.id);
  renderArticleProgress();
  if (persist) saveReading();
}
function toggleCloseRead() {
  const id = material.id;
  const alreadyRead = closeReadPassages.has(id);
  startCurrentPassage(false);
  if (alreadyRead) closeReadPassages.delete(id);
  else closeReadPassages.add(id);
  studyLog.recordCompletion(id,!alreadyRead);
  renderArticleProgress();
  saveReading();
  flash(alreadyRead ? "本篇已恢复为精读中" : "已精读 " + closeReadPassages.size + " 篇");
}
function latestMark() {
  return [...marks.values()].at(-1);
}
function refreshAnchorButton() {
  const mark = latestMark();
  const button = get("reading-anchor");
  button.disabled = !mark;
  const source = mark && getMaterial(mark.materialId);
  button.title = source ? source.exam + " · " + source.info.label + " · " + mark.text :
    "贴上第一张胶带后即可返回";
  button.setAttribute("aria-label",mark ? "回到最新贴纸 " + mark.text : "回到最新贴纸");
}
function markedInMaterial() {
  return [...marks.values()].filter((target) => !target.contextOnly && target.materialId === material.id &&
    target.sourceText === bySentence.get(target.sentence)?.display);
}
function automaticTapePart(target) {
  if (target.end > target.start || /\s/.test(target.text.trim())) return "phrase";
  const source = target.materialId === material?.id ? material : getMaterial(target.materialId);
  const form = norm(target.text);
  const context = target.entry?.pos || source?.occurrenceOverrides?.[target.sentence]?.[target.start]?.pos ||
    source?.overrides?.[target.sentence]?.[form]?.pos || source?.words?.[form]?.pos;
  if (context) return partForTape(context) || "other";
  const item = dictionaryEntry(target);
  return partForTape(item?.senses?.[0]?.[0] || (item?.variants?.[0] && formSenses(item.variants[0])[0]?.[0])) || "other";
}
function stickerColor(target) {
  if (tapePaletteInput.value !== "part") return tapeColor(wordSpanKey(target));
  const part = Object.hasOwn(tapeParts,target.tapePart) ? target.tapePart : automaticTapePart(target);
  return tapeParts[part].color;
}
const progressRail = get("tape-progress"), progressToggle = get("tape-progress-toggle");
const progressNote = get("tape-progress-note");
let progressPinned = false;
function setTapeProgressOpen(open) {
  if (!open) progressPinned = false;
  progressNote.hidden = !open;
  progressToggle.setAttribute("aria-expanded",String(open));
}
function updateTapeProgress() {
  const inArticle = currentPage === "read";
  progressRail.hidden = !inArticle;
  if (!inArticle) { setTapeProgressOpen(false); return; }
  const reviewed = [], unreviewed = [];
  const strengthening = new Set();
  const cards = new Set();
  for (const target of marks.values()) {
    if (target.materialId !== material.id) continue;
    cards.add(target.cardKey);
    const rating = ratings.get(target.cardKey);
    (rating ? reviewed : unreviewed).push(target);
    if (rating === "again" || rating === "hinted") strengthening.add(target.cardKey);
  }
  const total = reviewed.length + unreviewed.length;
  renderTapeStack(get("tape-reviewed-stack"),reviewed,stickerColor);
  renderTapeStack(get("tape-new-stack"),unreviewed,stickerColor);
  get("tape-progress-total").textContent = total;
  get("tape-reviewed-count").textContent = reviewed.length;
  get("tape-new-count").textContent = unreviewed.length;
  get("tape-progress-empty").hidden = total > 0;
  const detail = get("tape-progress-detail");
  detail.textContent = [
    cards.size < total ? cards.size + " 张复习卡" : "",
    strengthening.size ? strengthening.size + " 张卡待巩固" : "",
  ].filter(Boolean).join(" · ");
  detail.hidden = !detail.textContent;
  progressToggle.setAttribute("aria-label","本篇贴纸 " + total + " 张，已复习过 " + reviewed.length + " 张，未复习 " + unreviewed.length + " 张");
}
progressToggle.onclick = () => {
  progressPinned = !progressPinned;
  setTapeProgressOpen(progressPinned);
};
progressRail.addEventListener("pointerenter",(event) => {
  if (event.pointerType === "mouse") setTapeProgressOpen(true);
});
progressRail.addEventListener("pointerleave",() => {
  if (!progressPinned) setTapeProgressOpen(false);
});
document.addEventListener("pointerdown",(event) => {
  if (!progressNote.hidden && !progressRail.contains(event.target)) setTapeProgressOpen(false);
});
document.addEventListener("keydown",(event) => {
  if (event.key === "Escape" && !progressNote.hidden) setTapeProgressOpen(false);
});
function refreshTapes(changedKey,peeling) {
  if (!drawTapeLayer) return;
  const positions = new Map();
  for (const target of markedInMaterial()) {
    const key = wordSpanKey(target);
    if (!positions.has(key) || !target.contextual) positions.set(key,target);
  }
  const targets = [...positions.values()].map((target) => ({
    key:wordSpanKey(target),
    color:stickerColor(target),
    inQuestions:!target.sentence.startsWith("s"),
    first:bySentencePosition.get(target.sentence + ":" + target.start),
    last:bySentencePosition.get(target.sentence + ":" + target.end),
  }));
  if (bookCamera.active()) { bookCamera.tapes(targets,changedKey,peeling); return; }
  const source = targets.filter(({inQuestions}) => !inQuestions);
  if (folios.active()) { folios.draw(targets,changedKey,peeling); return; }
  drawTapeLayer(source,changedKey,peeling);
  drawQuestionTape?.(targets.filter(({inQuestions}) => inQuestions),changedKey,peeling);
}
function markState() {
  const positions = markedInMaterial();
  for (const [key, el] of bySentencePosition) {
    const token = byWord.get(key);
    const covers = (target) => target && target.sentence === token.sentence &&
      target.sourceText === bySentence.get(token.sentence).display &&
      target.start <= token.index && token.index <= target.end;
    el.classList.toggle("marked",positions.some(covers));
  }
  updateTapeProgress();
  renderReviewReminders();
}
function setLookup(target) {
  cancelLookupSignal();
  for (const word of lookupWords) word.classList.remove("current");
  activeLookup = target;
  lookupWords = [];
  if (!target || target.sourceText !== bySentence.get(target.sentence)?.display) return;
  for (let index = target.start; index <= target.end; index++) {
    const word = bySentencePosition.get(target.sentence+":"+index);
    if (!word) continue;
    word.classList.add("current");
    lookupWords.push(word);
  }
}
function toggleMark(target) {
  const key = markKey(target);
  const peeling = marks.has(key);
  if (peeling) {
    marks.delete(key);
    if (!groupCards(learningTargets()).some((card) => card.key === target.cardKey)) {
      ratings.delete(target.cardKey);
      dueDates.delete(target.cardKey);

    }
    flash("已揭下「" + target.text + "」的胶带");
  } else {
    marks.set(key,target);
    readingActivity.anchor(target);
    flash("已标记「"+target.text+"」，可在复习中找到");
  }
  studyLog.recordMark(target,!peeling);
  startCurrentPassage(false);
  markState();
  refreshTapes(wordSpanKey(target),peeling);
  refreshAnchorButton();
  saveReading();
  if (activeLookup) renderLookup();
}

function adjacentTapes(target) {
  const sameLine = markedInMaterial().filter((mark) => !mark.contextual && mark.sentence === target.sentence);
  const selected = sameLine.find((mark) => markKey(mark) === markKey(target)) ||
    sameLine.find((mark) => mark.start <= target.start && mark.end >= target.end);
  if (!selected || selected.mergeParts) return {selected};
  const neighbour = sameLine.find((mark) => mark.start === selected.end + 1) ||
    sameLine.find((mark) => mark.end + 1 === selected.start);
  if (!neighbour || neighbour.mergeParts) return {selected};
  const pair = [selected,neighbour].sort((a,b) => a.start-b.start);
  const sentence = bySentence.get(target.sentence);
  const merged = makeTarget(sentence,pair[0].start,pair[1].end);
  const available = hasOnlyWordGaps(merged.text) && !marks.has(markKey(merged));
  return {selected,merge:available ? {...merged,mergeParts:pair} : null};
}

function replaceTape(previous,replacements) {
  for (const target of previous) marks.delete(markKey(target));
  for (const target of replacements) marks.set(markKey(target),target);
  markState();
  showLookup(replacements[0]);
  refreshTapes(wordSpanKey(replacements[0]));
  refreshAnchorButton();
  saveReading();
  flash(replacements.length === 1 ? "已合并两张贴纸" : "已拆回两张贴纸");
}
function explanation(topic, title, html) {
  return '<section class="explain" data-topic="' + topic + '"><h3>' + esc(title) + '</h3>' + html + '</section>';
}
const confusableWords = {
  economist:"economics", retirement:"requirement", pension:"passion",
  occupation:"occasion", trend:"tend", tend:"trend", vary:"very",
  quit:"quite", career:"carrier", isolation:"insulation", physical:"physician",
};
function spellingPair(entry) {
  const first = entry.head, second = confusableWords[first];
  if (!second) return "";
  let start = 0, tail = 0;
  const shorter = Math.min(first.length,second.length);
  while (start < shorter && first[start] === second[start]) start++;
  while (tail < shorter - start && first.at(-1-tail) === second.at(-1-tail)) tail++;
  const spelling = (word) => '<b lang="en">' + esc(word.slice(0,start)) +
    '<span class="spell-difference">' + esc(word.slice(start,word.length-tail)) +
    "</span>" + esc(word.slice(word.length-tail)) + "</b>";
  return '<div class="spell-pair">' + spelling(first) +
    '<span aria-hidden="true">↔</span>' + spelling(second) + '</div>';
}
function entryExtras(entry) {
  return (entry?.confusion ? explanation("confusion","易混词",
    spellingPair(entry) + '<p>' + esc(entry.confusion) + '</p>') : '') +
    (entry?.morph ? explanation("morph","构词拆解",'<p>' + esc(entry.morph) + '</p>') : '');
}
function dictionaryExtras(item) {
  if (!item) return "";
  const other = dictionary.words[confusableWords[item.head]];
  const summary = (word) => '<p><b lang="en">' + esc(word.head) + '</b> · ' +
    esc(word.senses.slice(0,2).map((sense) => sense[1]).join("；")) + '</p>';
  return other ? explanation("confusion","易混词",spellingPair(item) + summary(item) + summary(other)) : '';
}
function dictionarySenseGroups(groups,language,{limit=Infinity,compactHead=""}={}) {
  const meanings = (rows) => '<ul class="lex-senses">' + rows.map((sense) =>
    '<li><b>' + esc(sense.meaning) + '</b>' +
    (sense.definition ? '<p lang="' + esc(language) + '">' + esc(sense.definition) + '</p>' : '') +
    (sense.example ? '<p class="lex-example" lang="' + esc(language) + '">' + esc(sense.example) + '</p>' : '') + '</li>'
  ).join("") + '</ul>';
  return groups.map(({label,senses}) => {
    const first = senses.slice(0,limit);
    const qualifiers = list => list.map(row=>row.pos && row.pos!==label
      ? {...row, meaning:row.pos + " · " + row.meaning} : row);
    const extra = senses.slice(limit);
    const dense = compactHead && !senses.some(row=>row.example || row.definition) &&
      senses.some(row=>glossarySegments(row.meaning).length>4);
    const summary = dense ? summarizeSenseGroup({label,senses},compactHead) : "";
    const display = summary && summary!=="完整释义见详解" ?
      '<p class="lex-common">'+esc(summary)+'</p><details><summary>完整'+esc(label)+'义项</summary>'+
        meanings(qualifiers(senses))+'</details>' :
      meanings(qualifiers(first)) + (extra.length
        ? '<details><summary>其余'+esc(label)+' · '+extra.length+'</summary>'+meanings(qualifiers(extra))+'</details>' : '');
    return '<section class="lex-group" data-lex-pos="'+esc(label)+'"><h4 tabindex="-1">'+esc(label)+'</h4>' + display + '</section>';
  }).join("");
}

function dictionarySourceDetails(view) {
  return view.common.length ? '<details class="lex-source-details"><summary>释义来源</summary><ul>' +
    view.common.flatMap(({label,senses})=>senses.map(sense=>'<li>'+esc(label)+' · '+esc(sense.meaning)+' <small>'+
      esc(sense.sources.join("、"))+'</small></li>')).join("")+'</ul></details>' : '';
}

function wordFormsPanel(view) {
  if (!view.forms.length) return "";
  return explanation("morph","原形与屈折",view.forms.map((entry) =>
    '<details class="lex-form"><summary><b lang="en">' + esc(entry.head) + '</b>' +
    (entry.type ? ' · ' + esc(entry.type) : '') + '</summary>' + dictionarySenseGroups(entry.groups,view.language) +
    englishDetails(entry) + '</details>'
  ).join(""));
}
function wordFormationPanel(target,item) {
  if (target.start !== target.end) return "";
  const {steps,related,root,rootWord} = wordFormation(norm(target.text),item);
  const curated = !steps.length && !root && item?.morph ? '<p>' + esc(item.morph) + '</p>' : '';
  const baseMeaning = (base) => {
    const entry = dictionary.words[dictionary.wordForms[base]] || offlineEntry(base,base);
    return entry?.senses[0]?.[1] ? shortGloss(entry.senses[0][1]) : "";
  };
  const parts = steps.map((step) => {
    const base = '<b lang="en">' + esc(step.base) + '</b>';
    const affix = '<b class="affix" lang="en">' + esc(step.affix) + '</b>';
    const formula = step.prefix ? affix + ' <span>+</span> ' + base : base + ' <span>+</span> ' + affix;
    const gloss = baseMeaning(step.base);
    return '<div class="formation-step"><p class="formation-formula"><b lang="en">' + esc(step.word) +
      '</b><span aria-hidden="true">←</span>' + formula + '</p><p>' + esc(step.meaning) +
      (step.spelling ? '。' + esc(step.spelling) : '') + '</p>' +
      (gloss ? '<p>词基 <span lang="en">' + esc(step.base) + '</span> · ' + esc(gloss) + '</p>' : '') + '</div>';
  }).join("");
  const rootPanel = root ? '<div class="formation-step"><p class="formation-formula"><b lang="en">' +
    esc(rootWord) + '</b><span aria-hidden="true">←</span>' + root.parts.map(([piece]) =>
      '<b class="affix" lang="en">' + esc(piece) + '</b>').join(' <span>+</span> ') + '</p>' +
    root.parts.map(([piece,meaning]) => '<p><span lang="en">' + esc(piece) + '</span> · ' + esc(meaning) + '</p>').join("") +
    '<p>' + esc(root.note) + '</p><a class="lex-source" href="' + esc(root.source) +
    '" target="_blank" rel="noopener noreferrer">词根来源 ↗</a></div>' : '';
  const family = related.length ? '<div class="formation-family">' +
    (parts || curated || root ? '<p><strong>同词族</strong></p>' : '') +
    related.map((word) => {
      const gloss = baseMeaning(word);
      return '<p><b lang="en">' + esc(word) + '</b>' + (gloss ? ' · ' + esc(gloss) : '') + '</p>';
    }).join("") + '</div>' : '';
  return parts || root || family || curated ? explanation("morph",parts || root || curated ? "词根与词缀" : "同词族",
    parts + rootPanel + curated + family) : '';
}
function englishDetails(item) {
  if (!item?.definitions?.length) return "";
  return '<details class="lex-english"><summary>查看英英释义</summary><ul lang="en">' +
    item.definitions.map(([pos,definition]) => '<li><span class="lex-pos" lang="zh-CN">' +
      esc(pos) + '</span>' + esc(definition) + '</li>').join("") + '</ul></details>';
}
function dictionaryHeading(target,item) {
  const form = item && norm(target.text) !== norm(item.head)
    ? (target.start === target.end && !target.contextOnly ? "原文 " + target.text + " → 原形 " + item.head : "原文写法 " + target.text)
    : "";
  const language = targetLanguage(target);
  const meta = [item?.reading,item?.ipa,form,item?.type].filter(Boolean).map(esc).join(" · ");
  return '<div class="lookup-heading"><h2 lang="' + esc(language) + '" tabindex="-1">' + esc(item?.head || target.text) + '</h2>' +
    pronunciationButton(target.text,language) + '</div>' + (meta ? '<p class="muted">' + meta + '</p>' : '');
}
function dictionaryDetails(target,item,actions = "",view = lookupPresentation(target,item)) {
  const english = isEnglishLanguage(view.language);
  const sentence = bySentence.get(target.sentence);
  const relationTarget = sentence && !analysisVisible(sentence) ? {...target,sourceText:"",entry:undefined} : target;
  if (!item) return explanation("meaning","常用义项",english ?
    '<p>本地词典暂未收录这个写法。</p>' : '<p>这份资料暂未附这个词的词条。</p>') + actions +
    (english ? relatedWordsPanel(relationTarget,{includeSelf:Boolean(target.dictionarySearch)}) : "");
  const index = view.common.length>3 ? '<nav class="lex-index" aria-label="词性索引">'+view.common.map(group=>
    '<button class="plain" type="button" data-lex-nav="'+esc(group.label)+'">'+esc(group.label)+'</button>').join("")+'</nav>' : "";
  const raw = view.raw.length ? '<details class="lex-source-details"><summary>ECDICT 原始细义</summary>' +
    dictionarySenseGroups(view.raw,view.language) + '</details>' : "";
  return explanation("meaning","常用义项",index+dictionarySenseGroups(view.common,view.language,{limit:3,compactHead:english ? view.head : ""})+
    raw + englishDetails(item) + dictionarySourceDetails(view)) + actions +
    (english ? relatedWordsPanel(relationTarget,{includeSelf:Boolean(target.dictionarySearch)}) +
      wordFormationPanel(target,item) + wordFormsPanel(view) + dictionaryExtras(item) :
      item.morph ? explanation("morph","构词与词形",'<p>'+esc(item.morph)+'</p>') : "");
}
function updateInspector(html, animate) {
  const content = get("inspect-content");
  stopEffect(content);
  content.innerHTML = html;
  hydrateRelatedWords(content);
  if (animate && bookCamera.active()) {
    playEffect(content,[{opacity:.78,transform:"perspective(750px) rotateY(-5deg) translateX(-4px)"},
      {opacity:1,transform:"none"}],{duration:128});
  } else if (animate) smoothIn(content,{distance:0,opacity:.86,duration:155});
}
function tapePartControl(target,id) {
  if (tapePaletteInput.value !== "part") return "";
  const auto = tapeParts[automaticTapePart(target)].label;
  const selected = target.tapePart;
  return '<label class="tape-part-field"><i class="tape-part-swatch" aria-hidden="true" style="--swatch:' +
    stickerColor(target) + '"></i>贴纸词性<select id="' + id + '">' +
    '<option value="">自动 · ' + auto + '</option>' +
    Object.entries(tapeParts).map(([key,{label}]) =>
      '<option value="' + key + '"' + (selected === key ? ' selected' : '') + '>' + label + '</option>').join("") +
    '</select></label>';
}
function bindTapePart(select,target) {
  if (!select) return;
  select.onchange = () => {
    const key = markKey(target);
    const existing = marks.get(key);
    if (!existing) return;
    const mark = {...existing};
    const value = select.value;
    if (Object.hasOwn(tapeParts,value)) mark.tapePart = value;
    else delete mark.tapePart;
    marks.set(key,mark);
    select.parentElement.querySelector(".tape-part-swatch").style.setProperty("--swatch",stickerColor(mark));
    refreshTapes();
    updateTapeProgress();
    saveReading();
  };
}
function renderLookup(animate = false, item = dictionaryEntry(activeLookup), view = lookupPresentation(activeLookup,item)) {
  const target = activeLookup;
  const companion = findCompanion(target);
  const {selected,merge} = adjacentTapes(target);
  const sentence = bySentence.get(target.sentence);
  const parts = target.start === target.end ? "" :
    '<div class="lookup-parts" aria-label="逐词查义">' +
    sentence.words.slice(target.start,target.end + 1).map((word,index) => '<button type="button" class="ghost" data-lookup-part="' +
      (target.start + index) + '">' + esc(word.text) + '</button>').join("") + '</div>';
  const marked = marks.has(markKey(target));
  const tape = selected || marks.get(markKey(target));
  get("inspect-kind").textContent = target.start === target.end ? "词典 · 单词" : "词典 · 短语";
  updateInspector(dictionaryHeading(target,item) + parts + dictionaryDetails(target,item,
    '<div class="inspect-actions"><button class="ghost" id="mark-entry">' + (marked ? "揭下胶带" : "贴上标记") + '</button>' +
    (marked ? memoryTag(memoryFor(target.cardKey)) : '') +
    (!item ? '<button type="button" class="plain" data-lookup-search>补查这个词</button>' : '') +
    (companion ? '<button class="plain" id="lookup-companion">查搭配 ' + esc(companion.text) + '</button>' : '') +
    (merge ? '<button class="plain" id="merge-tape">合并贴纸</button>' : '') +
    (selected?.mergeParts ? '<button class="plain" id="split-tape">拆回两张</button>' : '') + '</div>' +
    (tape ? tapePartControl(tape,"lookup-tape-part") : ''),view), animate);
  get("mark-entry").onclick = () => {
    toggleMark(target);
    get("mark-entry")?.focus({preventScroll:true});
  };
  bindTapePart(get("lookup-tape-part"),tape);
  if (get("lookup-companion")) get("lookup-companion").onclick = () =>
    showLookup(makeTarget(sentence,companion.start,companion.end));
  for (const button of get("inspect-content").querySelectorAll("[data-lookup-part]")) {
    button.onclick = () => showLookup(wordTarget(sentence,Number(button.dataset.lookupPart)));
  }
  if (merge) get("merge-tape").onclick = () => replaceTape(merge.mergeParts,[merge]);
  if (selected?.mergeParts) get("split-tape").onclick = () => replaceTape([selected],selected.mergeParts);
}
function showLookup(target, anchor, {waitForDoubleClick = false} = {}) {
  if (articleReview.active()) return;
  startCurrentPassage();
  setInspectedSentence(null);
  setLookup(target);
  get("inspector").scrollTop = 0;
  const item = dictionaryEntry(target);
  const view = lookupPresentation(target,item);
  if (anchor) showPeek(target,anchor,view);
  else closePeek(false,true);
  renderLookup(true,item,view);
  queueLookupSignal(target);
  if (!readerSettings.autoPronounce) return;
  if (waitForDoubleClick) {
    queueLookupPronunciation(target.text,() => activeLookup === target && readerSettings.autoPronounce &&
      currentPage === "read" && !articleReview.active() && !settingsDialog.open,targetLanguage(target));
  } else playPronunciation(target.text,{automatic:true,language:targetLanguage(target)});
}
function setInspectedSentence(element) {
  if (inspectedSentence) {
    inspectedSentence.removeAttribute("data-inspected");
    inspectedSentence.closest(".paragraph")?.querySelector("[data-pick]")?.removeAttribute("data-has-note");
  }
  setInspectedChunk(null);
  inspectedSentence = element;
  if (element) {
    element.dataset.inspected = "";
    const trigger = element.closest(".paragraph")?.querySelector("[data-pick]");
    if (trigger) trigger.dataset.hasNote = "";
  }
}
let chunkWords = [];
function setInspectedChunk(button) {
  inspectedChunk?.setAttribute("aria-pressed","false");
  for (const word of chunkWords) word.removeAttribute("data-chunk-highlight");
  chunkWords = [];
  CSS.highlights?.delete("judu-chunk");
  inspectedChunk = button;
  if (!button) return;
  button.setAttribute("aria-pressed","true");
  const id = inspectedSentence.dataset.sentence;
  for (let index = Number(button.dataset.chunkStart); index <= Number(button.dataset.chunkEnd); index++) {
    const word = bySentencePosition.get(id+":"+index);
    if (!word) continue;
    chunkWords.push(word);
  }
  if (chunkWords.length && CSS.highlights && typeof Highlight === "function") {
    const range = document.createRange();
    range.setStartBefore(chunkWords[0]);
    range.setEndAfter(chunkWords.at(-1));
    CSS.highlights.set("judu-chunk",new Highlight(range));
  } else {
    for (const word of chunkWords) word.dataset.chunkHighlight = "";
  }
}
function renderSentenceChunks(sentence) {
  const keys = sentence.words.map(({text}) => norm(text));
  return '<dl>' + sentence.chunks.map((chunk,index) => {
    const parts = tokensFor(chunk.en,material.language).map(({text}) => norm(text));
    const matches = [];
    for (let index = 0; parts.length && index <= keys.length - parts.length; index++) {
      const end = index + parts.length - 1;
      if (parts.every((word,offset) => keys[index+offset] === word) &&
          !sentence.display.slice(sentence.words[index].char,sentence.words[end].char).includes("___")) matches.push(index);
    }
    const start = matches[0];
    const content = analysisField("chunk-"+index,chunk.en);
    const english = matches.length === 1 ?
      '<span class="chunk-link" tabindex="0" role="button" aria-pressed="false" data-chunk-start="' + start +
      '" data-chunk-end="' + (start+parts.length-1) + '">' + content + '</span>' : content;
    return '<div class="chunk-row"><dt lang="' + esc(material.language) + '">' + english + '</dt><dd>' + analysisField('chunk-translation-'+index,chunk.zh) + '</dd></div>';
  }).join("") + '</dl>';
}
function selectParagraph(number) {
  picking = picking === number ? null : number;
  closePeek();
  for (const section of get("passage").querySelectorAll(".paragraph")) {
    const on = Number(section.dataset.paragraph) === picking;
    if (section.classList.contains("picking") === on) continue;
    section.classList.toggle("picking",on);
    const button = section.querySelector("[data-pick]");
    if (button) {
      button.setAttribute("aria-pressed",String(on));
      button.textContent = on ? "选句中" : "选句";
    }
    for (const s of section.querySelectorAll(".sentence")) {
      if (on) {
        s.tabIndex = 0;
        s.setAttribute("role","button");
      } else {
        s.removeAttribute("tabindex");
        s.removeAttribute("role");
      }
    }
  }
}
const analysisVisible = (sentence) => canAnalyzeSourceSentence(material,sentence.display,completed);
const isAnalysisMark = (target) => Boolean(target.contextual);

function analysisField(field,text) {
  return '<span data-analysis-field="' + field + '">' + renderText(text) + '</span>';
}

function renderSentenceAnalysis(sentence) {
  const available = analysisVisible(sentence);
  const title = '<div class="analysis-block" data-analysis-sentence="' + esc(sentence.id) +
    '"><h2 class="sentence-title" lang="' + esc(material.language) + '">' +
    analysisField("title",available ? sentence.en : sentence.display) + '</h2>';
  if (!available) {
    return title + '<p class="muted">这句话含有选词填空。点「本篇做完」后可查看完整句子及讲解。</p></div>';
  }
  const translation = sentence.literal || sentence.zh;
  return title + '<button type="button" class="ghost analysis-save-selection" data-analysis-selection hidden>贴纸</button>' +
    (sentence.chunks?.length ? explanation("chunks","意群对照",renderSentenceChunks(sentence)) : "") +
    (sentence.grammar || sentence.gist ? explanation("structure","结构与指代",
      '<p>' + analysisField(sentence.grammar ? "grammar" : "gist",sentence.grammar || sentence.gist) + '</p>' +
      (sentence.gist && sentence.grammar ? '<p>' + analysisField("gist",sentence.gist) + '</p>' : "")) : "") +
    (sentence.steps?.length ? explanation("usage","怎样读这句",'<ol>' + sentence.steps.map((step,index) =>
      '<li>' + analysisField("step-"+index,step) + '</li>').join("") + '</ol>') : "") +
    (sentence.trap ? explanation("confusion","容易误读的地方",'<p>' + analysisField("trap",sentence.trap) + '</p>') : "") +
    sentenceVocabulary(contextualTargets(sentence)) +
    (translation ? explanation("meaning",sentence.literal ? "单句直译" : "单句参考译文",
      '<p class="definition">' + analysisField("translation",translation) + '</p>') : "") +
    (!(translation || sentence.context.length || sentence.grammar || sentence.gist || sentence.chunks?.length || sentence.steps?.length || sentence.trap) ?
      '<p class="muted">这一句暂未附解析。</p>' : '') +
    '<button type="button" class="plain" data-return-source="' + esc(sentence.id) + '">回原句 ↗</button></div>';
}

function findAnalysisAnchor(fields,target) {
  if (target.analysisAnchor) {
    const {field,start,end} = target.analysisAnchor;
    const node = fields.find((item)=>item.dataset.analysisField === field);
    if (!node) return null;
    const text = node.textContent;
    if (text.slice(start,end) === target.text) return {node,start,end};
    const offset = text.indexOf(target.text);
    return offset >= 0 && offset === text.lastIndexOf(target.text) ?
      {node,start:offset,end:offset+target.text.length} : null;
  }
  // Older stickers stored only their text. Prefer its vocabulary entry, then the first other match.
  const needle = target.text.toLowerCase();
  const node = fields.find((item)=>item.dataset.analysisField.startsWith("term-") && item.textContent.toLowerCase() === needle) ||
    fields.find((item)=>item.textContent.toLowerCase().includes(needle));
  if (!node) return null;
  const start = node.textContent.toLowerCase().indexOf(needle);
  return {node,start,end:start+target.text.length};
}

function paintAnalysisTapes(block,sentence,cue = null) {
  const fields = [...block.querySelectorAll("[data-analysis-field]")];
  const grouped = new Map();
  const targets = [...marks.values()].filter((target)=>isAnalysisMark(target) &&
    target.materialId === material.id && target.sentence === sentence.id && target.sourceText === sentence.display);
  for (const target of targets) {
    const spot = findAnalysisAnchor(fields,target);
    if (!spot) continue;
    const {node,start,end} = spot;
    if (!grouped.has(node)) grouped.set(node,[]);
    grouped.get(node).push({start,end,target,cue:cue?.cardKey === target.cardKey});
  }
  for (const [field,spans] of grouped) {
    const walk = document.createTreeWalker(field,NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    let offset = 0;
    for (const node of nodes) {
      const text = node.data, base = offset;
      offset += text.length;
      const touching = spans.filter(({start,end})=>end > base && start < offset);
      if (!touching.length) continue;
      const cuts = [...new Set([base,offset,...touching.flatMap(({start,end})=>
        [Math.max(base,start),Math.min(offset,end)])])].sort((a,b)=>a-b);
      const fragment = document.createDocumentFragment();
      for (let i = 1; i < cuts.length; i++) {
        const low = cuts[i-1], high = cuts[i];
        const covering = touching.filter(({start,end})=>start <= low && end >= high);
        const textNode = document.createTextNode(text.slice(low-base,high-base));
        const active = covering.find((item)=>item.cue) || covering.at(-1);
        if (!active) { fragment.append(textNode); continue; }
        const tape = document.createElement("mark");
        tape.className = "analysis-tape";
        tape.style.setProperty("--analysis-tape",stickerColor(active.target));
        if (active.cue) tape.dataset.recallAnchor = "";
        tape.append(textNode);
        fragment.append(tape);
      }
      node.replaceWith(fragment);
    }
  }
  return block.querySelector("[data-recall-anchor]");
}

function inspectSentence(sentence) {
  const focusWasInside = document.activeElement?.matches(".sentence");
  const origin = get("passage").querySelector('[data-sentence="'+CSS.escape(sentence.id)+'"]');
  const focusButton = origin?.closest(".paragraph")?.querySelector("[data-pick]");
  window.getSelection()?.removeAllRanges();
  analysisSelection = null;
  startCurrentPassage();
  selectParagraph(null);
  closePeek(true,true);
  setLookup(null);
  setInspectedSentence(origin);
  get("inspector").scrollTop = 0;
  get("inspect-kind").textContent = "句子解析";
  paintSentenceAnalysis(sentence,true);
  if (analysisVisible(sentence) && (sentence.chunks?.length || sentence.grammar || sentence.gist ||
      sentence.literal || sentence.zh || sentence.steps?.length || sentence.context.length || sentence.trap)) {
    const id = material.id;
    readingActivity.analyze(id,sentence.id,()=>material.id === id &&
      get("inspect-content").firstElementChild?.dataset.analysisSentence === sentence.id);
  }
  if (focusWasInside) focusButton?.focus({preventScroll:true});
}
function paintSentenceAnalysis(sentence,animate = false) {
  const pane = get("inspect-content");
  const expanded = pane.querySelector(".sentence-more")?.open;
  updateInspector(renderSentenceAnalysis(sentence),animate);
  if (expanded && !animate) pane.querySelector(".sentence-more")?.setAttribute("open","");
  if (analysisVisible(sentence)) paintAnalysisTapes(pane.firstElementChild,sentence);
}

let analysisSelection;
function selectionField(node) {
  return (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("[data-analysis-field]");
}
function selectedAnalysisTarget(block,range) {
  const field = selectionField(range.startContainer);
  if (!field || field !== selectionField(range.endContainer) || !block.contains(field)) return null;
  const raw = range.toString();
  const text = raw.trim();
  const language = material.language;
  const english = /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}+=&]+$/u;
  if (!text || text.length > 10000 ||
      (isEnglishLanguage(language) ? !english.test(text) || !/\p{Script=Latin}/u.test(text) : !/\p{L}/u.test(text))) return null;
  const prefix = document.createRange();
  prefix.selectNodeContents(field);
  prefix.setEnd(range.startContainer,range.startOffset);
  const start = prefix.toString().length + raw.indexOf(text);
  const sentence = bySentence.get(block.dataset.analysisSentence);
  if (!sentence?.words.length) return null;
  const analysisAnchor = {field:field.dataset.analysisField,start,end:start+text.length};
  const cardKey = ["详解",material.id,sentence.id,analysisAnchor.field,start,analysisAnchor.end].join("｜");
  return {...makeTarget(sentence,0,0),text,cardKey,contextual:true,contextOnly:true,analysisAnchor};
}
document.addEventListener("selectionchange",() => {
  const pane = get("inspector");
  const button = get("inspect-content").querySelector("[data-analysis-selection]");
  if (!button || articleReview.active()) return;
  const selection = window.getSelection();
  const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
  analysisSelection = range && selectedAnalysisTarget(button.closest(".analysis-block"),range);
  button.hidden = !analysisSelection;
  if (!analysisSelection) return;
  button.textContent = marks.has(markKey(analysisSelection)) ? "揭下选中贴纸" : "给选中文字贴纸";
  const first = range.getClientRects()[0];
  if (!first) { button.hidden = true; return; }
  const area = pane.getBoundingClientRect();
  const left = Math.max(area.left+6,Math.min(first.left,area.right-button.offsetWidth-8));
  const top = Math.max(area.top+4,Math.min(first.bottom,area.bottom-button.offsetHeight-10));
  Object.assign(button.style,{left:left+"px",top:top+"px"});
});
get("inspector").addEventListener("scroll",()=>{
  const button = get("inspect-content").querySelector("[data-analysis-selection]");
  if (button) button.hidden = true;
},{passive:true});
get("inspect-content").addEventListener("pointerdown",(event) => {
  if (event.target.closest("[data-analysis-selection]")) event.preventDefault();
});
get("inspect-content").addEventListener("keydown",(event) => {
  if (["Enter"," "].includes(event.key) && event.target.matches(".chunk-link")) {
    event.preventDefault();
    event.target.click();
  }
});
get("inspect-content").addEventListener("click",(event) => {
  if (articleReview.active()) return;
  if (event.target.closest("[data-analysis-selection]") && analysisSelection) {
    const sentence = bySentence.get(analysisSelection.sentence);
    toggleMark(analysisSelection);
    analysisSelection = null;
    window.getSelection()?.removeAllRanges();
    paintSentenceAnalysis(sentence);
    return;
  }
  const button = event.target.closest(".chunk-link");
  if (button && inspectedSentence && window.getSelection()?.isCollapsed !== false) {
    setInspectedChunk(button === inspectedChunk ? null : button);
    if (inspectedChunk) goToSource(chunkWords[0] || inspectedSentence);
  }
  const source = event.target.closest("[data-return-source]");
  if (source) goToSource(bySentencePosition.get(source.dataset.returnSource+":0") ||
    get("passage").querySelector('[data-sentence="'+CSS.escape(source.dataset.returnSource)+'"]'));
  const question = event.target.closest("[data-return-question]");
  if (question) goToSource(get("reader").querySelector('[data-question-note="'+CSS.escape(question.dataset.returnQuestion)+'"]'));
});

function contextualTargets(sentence) {
  const candidates = [];
  for (const phrase of sentence.phrases) candidates.push(makeTarget(sentence,phrase.start,phrase.end,phrase.entry));
  sentence.words.forEach((_,index) => candidates.push(wordTarget(sentence,index,true)));
  const entries = new Map();
  for (const target of candidates) {
    if (target?.entry?.meaning && !entries.has(target.cardKey)) entries.set(target.cardKey,{...target,contextual:true});
  }
  for (const phrase of sentence.context) {
    const cue = phrase.sense || norm(phrase.text) + "｜" + phrase.meaning;
    const key = isEnglishLanguage(material.language) ? cue : material.language+"｜"+cue;
    if (!entries.has(key) && sentence.words.length) entries.set(key,{
      ...makeTarget(sentence,0,0,{head:phrase.text,meaning:phrase.meaning,use:phrase.explanation}),
      text:phrase.text,cardKey:key,contextual:true,contextOnly:true,
    });
  }
  return [...entries.values()];
}
function sentenceVocabulary(values) {
  if (!values.length) return "";
  const list = (items,offset) => '<ul class="sentence-words">' + items.map((target,index) => {
    const key = "term-"+(offset+index);
    return '<li><span class="sentence-word-head"><b lang="' + esc(material.language) + '">' + analysisField(key,target.text) +
      '</b> · ' + analysisField(key+"-meaning",target.entry.meaning) + '</span>' +
      (target.entry.use ? '<p>' + analysisField(key+"-use",target.entry.use) + '</p>' : '') + '</li>';
  }).join("") + '</ul>';
  const extra = values.slice(2);
  return explanation("usage","本句词语用法",list(values.slice(0,2),0) +
    (extra.length ? '<details class="sentence-more"><summary>其余词语</summary>' + list(extra,2) + '</details>' : ''));
}

function lookupSelection() {
  if (articleReview.active()) return;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const head = range.startContainer.parentElement?.closest(".sentence");
  const tail = range.endContainer.parentElement?.closest(".sentence");
  if (!head || head !== tail || !get("reader").contains(head)) return;
  const selected = norm(selection.toString());
  const length = tokensFor(selected,material.language).length;
  if (length < 2) return;
  const sentence = bySentence.get(head.dataset.sentence);
  for (let start = 0; start + length <= sentence.words.length; start++) {
    const end = start + length - 1;
    const first = bySentencePosition.get(sentence.id+":"+start);
    const last = bySentencePosition.get(sentence.id+":"+end);
    if (!range.intersectsNode(first) || !range.intersectsNode(last)) continue;
    const target = makeTarget(sentence,start,end);
    if (norm(target.text) !== selected) continue;
    if (hasOnlyWordGaps(target.text)) { showLookup(target,range); return; }
  }
  closePeek();
}

get("reader").addEventListener("pointerdown",(event) => {
  if (event.button !== 0) return;
  readingPointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
  selectionGesture = false;
});
get("reader").addEventListener("pointerup",(event) => {
  const from = readingPointer;
  readingPointer = null;
  selectionGesture = from?.id === event.pointerId &&
    Math.hypot(event.clientX-from.x,event.clientY-from.y) > 4;
  if (picking !== null || event.button !== 0 || (!selectionGesture && event.pointerType !== "touch")) return;
  if (!event.target.closest(".sentence")) return;
  setTimeout(lookupSelection,0);
});
get("reader").addEventListener("pointercancel",() => {
  readingPointer = null;
  selectionGesture = false;
});
get("reader").addEventListener("mousedown",(event) => {
  if (event.button === 0 && event.detail === 2 && event.target.closest("[data-token]")) cancelPendingPronunciation();
});
get("reader").addEventListener("click",(event) => {
  if (event.detail <= 1) skipPairedDoubleClick = false;
  const bookmark = event.target.closest("[data-bookmark]");
  if (bookmark) {
    const section = bookmark.closest(".paragraph");
    const reader = get("reader");
    const words = section.querySelectorAll(".word");
    const focused = inspectedSentence && section.contains(inspectedSentence) ? inspectedSentence.querySelector(".word") : null;
    rememberReadingWord(focused || captureLine(reader,words)?.node || words[0],true);
    return;
  }
  const pick = event.target.closest("[data-pick]");
  if (pick) { selectParagraph(Number(pick.dataset.pick)); return; }
  const translation = event.target.closest("[data-translate]");
  if (translation && completed) {
    flushReadingPosition();
    suspendReadingTracking();
    const id = Number(translation.dataset.translate);
    if (passages.has(id)) passages.delete(id); else passages.add(id);
    translation.setAttribute("aria-expanded",String(passages.has(id)));
    const paragraph = translation.closest(".paragraph").getAttribute("aria-label");
    translation.setAttribute("aria-label",(passages.has(id) ? "收起" : "展开")+paragraph+translation.textContent);
    const block = get("passage").querySelector('[data-translated="'+id+'"]');
    if (bookCamera.active()) { block.hidden = !passages.has(id); bookCamera.layout(translation); refreshTapes(); }
    else if (folios.active()) {
      block.hidden = !passages.has(id);
      if (!block.hidden) block.scrollIntoView({block:"nearest",behavior:"instant"});
      else translation.scrollIntoView({block:"nearest",behavior:"instant"});
    } else revealBlock(block,passages.has(id));
    closePeek(); return;
  }
  const sentenceEl = event.target.closest(".sentence");
  if (!sentenceEl) return;
  const sentence = bySentence.get(sentenceEl.dataset.sentence);
  if (picking === sentence.paragraph) { inspectSentence(sentence); return; }
  const word = event.target.closest("[data-token]");
  if (!word) return;
  const selection = window.getSelection();
  const afterSentence = get("inspect-kind").textContent === "句子解析";
  if ((event.detail > 1 && !afterSentence) || (selectionGesture && selection && !selection.isCollapsed)) return;
  // A fast word click after choosing a sentence can be the second click of a native double-click.
  skipPairedDoubleClick = afterSentence && event.detail > 1;
  selection?.removeAllRanges();
  const index = byWord.get(word.dataset.token).index;
  showLookup(wordTarget(sentence,index),word,{waitForDoubleClick:event.detail === 1});
});
get("reader").addEventListener("dblclick",(event) => {
  const word = event.target.closest("[data-token]");
  if (!word) return;
  if (skipPairedDoubleClick) { skipPairedDoubleClick = false; return; }
  if (selectionGesture || picking !== null) return;
  const {sentence,index} = byWord.get(word.dataset.token);
  cancelPendingPronunciation();
  closePeek(true,true);
  event.preventDefault();
  window.getSelection()?.removeAllRanges();
  const target=wordTarget(bySentence.get(sentence),index);
  if (!marks.has(markKey(target)) && (!activeLookup || wordSpanKey(activeLookup)!==wordSpanKey(target))) {
    setInspectedSentence(null);
    setLookup(target);
    get("inspector").scrollTop=0;
  }
  toggleMark(target);
});
get("reader").addEventListener("keydown",(event) => {
  const s = event.target.closest(".sentence");
  if (!s || !["Enter"," "].includes(event.key)) return;
  const sentence = bySentence.get(s.dataset.sentence);
  if (sentence?.paragraph === picking) { event.preventDefault(); inspectSentence(sentence); }
});
document.addEventListener("keydown",(event) => {
  if (event.key === "Escape" && !event.target.closest?.("dialog[open]")) {
    if (bookCamera.active() ? articleReview.pause() : articleReview.close(true)) return;
    if (picking !== null && document.activeElement?.matches(".sentence")) {
      get("passage").querySelector('[data-pick="'+picking+'"]').focus();
    }
    selectParagraph(null); closePeek();
  }
});
document.addEventListener("pointerdown",(event) => {
  if (!event.target.closest("[data-token],#inspector")) closePeek();
  if (picking !== null && !event.target.closest(".paragraph.picking, [data-pick]")) selectParagraph(null);
});
document.addEventListener("click",(event) => {
  if (!event.target.closest(".folio-body .help,.folio-exercises")) animateDetails(event);
});
get("reader").addEventListener("scroll",() => {
  if (divider.dataset.dragging === undefined) closePeek();
  queueReadingPosition();
},{passive:true});
window.addEventListener("resize",() => placePeek(),{passive:true});

function backToArticle() {
  if (bookCamera.active()) bookCamera.first();
  else get("reader").scrollTo({top:0,behavior:"instant"});
}

function finishPassage() {
  flushReadingPosition();
  suspendReadingTracking();
  if (completed) {
    backToArticle();
    return;
  }
  completed = true;
  startCurrentPassage(false);
  finished.add(material.id);
  updateCompleted();
  saveReading();
  backToArticle();
  flash(get("finish-note").textContent);
}
function updateCompleted() {
  const buttons = [...get("passage").querySelectorAll("[data-translate]")];
  const hasQuestions = Boolean(material.questions.length);
  get("finish-below").textContent = completed ? "已读完 · 回到文章" : hasQuestions ? "本篇做完" : "本篇读完";
  const available = [buttons.length && "段落译文",hasQuestions && "参考答案"].filter(Boolean).join("和");
  get("finish-note").textContent = completed ?
    (available ? "已开放" + available : "") :
    (available ? "读完后可以查看" + available : "");
  buttons.forEach((b) => { b.hidden = !completed; });
  get("reader").querySelectorAll("[data-answer]").forEach((p) => { p.hidden = !completed; });
  folios.layoutExercises();
  refreshTapes();
  bookCamera.schedule();
}
get("go-questions").onclick = () => {
  flushReadingPosition();
  suspendReadingTracking();
  startCurrentPassage();
  const heading = get("question-start");
  if (bookCamera.active()) goToSource(heading);
  else heading?.scrollIntoView({block:"start",behavior:"auto"});
};
get("reader").addEventListener("change",(event) => {
  const {question} = event.target.dataset;
  if (!question) return;
  startCurrentPassage(false);
  const savedChoices = choices.get(material.id) || {};
  savedChoices[question] = event.target.value;
  choices.set(material.id,savedChoices);
  saveReading();
});
get("reader").addEventListener("click",(event) => {
  const button = event.target.closest("[data-question-note]");
  if (!button || !completed) return;
  const question = material.questions.find(({id}) => String(id) === button.dataset.questionNote);
  if (!question) return;
  setLookup(null);
  setInspectedSentence(null);
  closePeek(false,true);
  const evidence = (question.evidence || []).map((id) => bySentence.get(id)).filter(Boolean);
  const options = ["c1","c2","reading"].includes(material.key) ?
    question.options.filter(([, , zh]) => zh).map(([key, , zh]) => '<li>' + esc(key + ") " + zh) + '</li>').join("") : "";
  get("inspect-kind").textContent = "试题批注";
  get("inspector").scrollTop = 0;
  updateInspector('<h2 lang="zh-CN" tabindex="-1">第 ' + question.id + ' 题</h2><p lang="' + esc(material.language) + '">' + esc(question.prompt) + '</p>' +
    explanation("meaning","参考答案",'<p>' + esc(question.answer || "未附参考答案") + '</p>' +
      (question.explanation ? '<p>' + esc(question.explanation) + '</p>' : "")) +
    (evidence.length ? explanation("example","原文依据",evidence.map(({display,id}) =>
      '<p lang="' + esc(material.language) + '">' + esc(display) + '</p><button type="button" class="plain" data-return-source="' +
      esc(id) + '">看原文 ↗</button>').join("")) : "") +
    (question.zh || options ? explanation("translation","题目译文",
      (question.zh ? '<p>' + esc(question.zh) + '</p>' : "") + (options ? '<ul>' + options + '</ul>' : "")) : "") +
      '<button type="button" class="plain" data-return-question="' + esc(question.id) + '">回第 ' + esc(question.id) + ' 题</button>',true);
  if (event.detail === 0) get("inspect-content").querySelector("h2").focus({preventScroll:true});
});
get("reader").addEventListener("toggle",(event) => {
  const section = event.target.closest(".questions");
  if (!section) return;
  if (section.classList.contains("folio-exercises")) {
    const pane = get("reader");
    const node = event.target.querySelector("summary");
    const top = node?.getBoundingClientRect().top;
    suspendReadingTracking();
    folios.layoutExercises();
    if (node) restoreCapturedLine({pane,node,top});
  }
  bookCamera.schedule();
  refreshTapes();
},true);
get("reader").querySelector(".paper-head").addEventListener("toggle",() => bookCamera.schedule(),true);

function markedSourceSentence(target) {
  const exact = bySentence.get(target.sentence);
  return exact?.display === target.sourceText ? exact :
    [...bySentence.values()].find((sentence) => sentence.display === target.sourceText);
}
function locateMarkedSource(target) {
  if (!openMaterial(target.materialId,{visit:true})) return null;
  const source = markedSourceSentence(target);
  if (!source) return null;
  const word = bySentencePosition.get(source.id + ":" + target.start);
  return word ? {source,word} : null;
}
function focusSourceWord(word) {
  suspendReadingTracking();
  if (bookCamera.active()) bookCamera.focus(word,false);
  else word.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
  word.tabIndex = -1;
  word.focus({preventScroll:true});
}
get("reading-anchor").onclick = () => {
  const target = latestMark();
  if (!target) return;
  const match = locateMarkedSource(target);
  if (!match) { flash("这处原句已重新分段，已回到对应篇目。"); return; }
  selectParagraph(null);
  focusSourceWord(match.word);
  match.word.classList.add("anchor-target");
  setTimeout(() => match.word.classList.remove("anchor-target"),1300);
};
const quizPairs = [
  [["economist","经济学家"],["economics","经济学"]],
  [["pension","养老金"],["passion","热情"]],
  [["career","职业生涯"],["carrier","运送者；载体"]],
  [["vary","有所不同"],["very","非常"]],
  [["isolation","孤立；隔绝"],["insulation","隔热；绝缘"]],
  [["occupation","职业"],["occasion","场合；时机"]],
  [["physical","身体的；物理的"],["physician","医生"]],
];
const pairVisits = new Map(), matchMistakes = new Map();
const matched = new Set();
let matchRound = [], pickedMatch = null, wrongChoice = null;
function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length-1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}
function drawMatchLines(animateWord) {
  const board = get("match-board").getBoundingClientRect();
  const output = get("match-lines");
  output.replaceChildren();
  if (board.width === 0) return;
  const curved = document.body.dataset.paperTheme === "manuscript" && CSS.supports("clip-path","path('M0 0L1 1Z')");
  for (const word of matched) {
    const from = get("match-words").querySelector('[data-match="' + word + '"]').getBoundingClientRect();
    const to = get("match-meanings").querySelector('[data-match="' + word + '"]').getBoundingClientRect();
    const left = from.right - board.left;
    const start = from.top + from.height / 2 - board.top;
    const end = to.top + to.height / 2 - board.top;
    const dx = to.left - from.right, dy = end - start;
    const line = document.createElement("i");
    const rotation = "rotate(" + Math.atan2(dy,dx) + "rad)";
    line.className = "match-line";
    line.style.left = left + "px";
    if (curved) {
      const top = Math.min(start,end) - 1, a = start - top, b = end - top;
      const bend = dx * .58, returnBend = dx - bend;
      Object.assign(line.style,{top:top+"px",width:dx+"px",height:(Math.abs(dy)+2)+"px",
        clipPath:`path("M0 ${a-1} C${bend} ${a-1} ${returnBend} ${b-1} ${dx} ${b-1} L${dx} ${b+1} C${returnBend} ${b+1} ${bend} ${a+1} 0 ${a+1} Z")`});
    } else {
      Object.assign(line.style,{top:(start-1)+"px",width:Math.hypot(dx,dy)+"px",transform:rotation});
    }
    output.append(line);
    if (word === animateWord) {
      const motion = curved ? [{opacity:0},{opacity:1}] :
        [{opacity:.5,transform:rotation+" scaleX(.10)"},{opacity:1,transform:rotation+" scaleX(1)"}];
      playEffect(line,motion,{duration:210});
    }
  }
}
function setMatchFeedback(text, retry = false) {
  get("match-feedback").textContent = text;
  get("match-feedback").dataset.result = retry ? "retry" : "ok";
}
function syncMatch(animateWord) {
  for (const button of get("match-board").querySelectorAll(".match-option")) {
    const id = button.dataset.match;
    const complete = matched.has(id);
    button.disabled = complete;
    if (button.lang === "en") button.setAttribute("aria-pressed",String(!complete && pickedMatch === id));
    button.querySelector(".match-check").textContent = complete ? "✓" : "";
    if (button.parentElement.id === "match-meanings" && id === wrongChoice) button.dataset.miss = "true";
    else delete button.dataset.miss;
  }
  get("match-progress").textContent = matched.size + " / " + matchRound.length + " 已配对";
  drawMatchLines(animateWord);
}
function chooseMeaning(word) {
  if (!pickedMatch) {
    setMatchFeedback("先选左边的单词。",true);
    return;
  }
  if (pickedMatch !== word) {
    matchMistakes.set(pickedMatch,(matchMistakes.get(pickedMatch) || 0)+1);
    wrongChoice = word;
    setMatchFeedback("这两个没配上。再给 " + pickedMatch + " 选一个意思。",true);
    syncMatch();
    return;
  }
  matched.add(word);
  wrongChoice = null;
  pickedMatch = null;
  const done = matched.size === matchRound.length;
  setMatchFeedback(done ? "这一组全部配对了。" : "配对成功，选下一个词。");
  syncMatch(word);
  const nextWord = get("match-words").querySelector("button:enabled");
  (nextWord || get("match-next")).focus({preventScroll:true});
}
function reviewMatchPairs() {
  return quizPairs.filter((pair) => pair.every(([word])=>reviewWordInRange(word)));
}
function startMatchRound() {
  const needsWork = new Set(groupCards(marks.values()).filter((card) => {
    const state = memoryFor(card.key);
    return state === "again" || state === "hinted";
  }).map((card) => card.target.entry?.head));
  const score = (pair) => pair.reduce((total,[word]) =>
    total + (needsWork.has(word) ? 5 : 0) + Math.min(matchMistakes.get(word) || 0,3),0) -
    (pairVisits.get(pair) || 0)*4;
  const pairs = shuffle(reviewMatchPairs()).sort((a,b) => score(b)-score(a)).slice(0,3);
  for (const pair of pairs) pairVisits.set(pair,(pairVisits.get(pair) || 0)+1);
  matchRound = shuffle(pairs.flat());
  let meanings = shuffle(matchRound);
  if (meanings.every((entry,index) => entry === matchRound[index])) meanings = [...meanings.slice(1),meanings[0]];
  matched.clear();
  pickedMatch = null;
  wrongChoice = null;
  const option = (id, label, isWord) => '<button type="button" class="match-option" data-match="' +
    esc(id) + '"' + (isWord ? ' lang="en" aria-pressed="false"' : '') + '><span class="match-label">' +
    esc(label) + '</span><span class="match-check" aria-hidden="true"></span></button>';
  get("match-words").innerHTML = '<h2>单词</h2>' + matchRound.map(([word]) => option(word,word,true)).join("");
  get("match-meanings").innerHTML = '<h2>意思</h2>' + meanings.map(([word,meaning]) => option(word,meaning,false)).join("");
  for (const button of get("match-words").querySelectorAll("button")) button.onclick = () => {
    pickedMatch = pickedMatch === button.dataset.match ? null : button.dataset.match;
    wrongChoice = null;
    setMatchFeedback(pickedMatch ? "给 " + pickedMatch + " 选一个意思。" : "");
    syncMatch();
  };
  for (const button of get("match-meanings").querySelectorAll("button")) {
    button.onclick = () => chooseMeaning(button.dataset.match);
  }
  setMatchFeedback("");
  syncMatch();
}
get("match-next").onclick = () => {
  startMatchRound();
  get("match-words").querySelector("button")?.focus({preventScroll:true});
};
if (typeof ResizeObserver === "function") {
  new ResizeObserver(() => drawMatchLines()).observe(get("match-board"));
}


const divider = get("divider");
const asideStorage = "judu-reader.aside-ratio";
let asideRatio = readLocal(asideStorage,null);
let dividerDrag, asideFrame = 0;
if (typeof ResizeObserver === "function") {
  const observer = new ResizeObserver(() => refreshTapes());
  observer.observe(get("passage"));
  observer.observe(get("questions"));
}
function asideLimits() {
  const width = get("workspace").clientWidth;
  return {width,min:width <= 780 ? 220 : 240,max:Math.min(540,Math.round(width*.54))};
}
function captureLine(pane, elements) {
  const viewport = pane.getBoundingClientRect();
  const line = viewport.top + viewport.height*.34;
  let nearest = null, distance = Infinity;
  for (const node of elements) {
    const rect = node.getBoundingClientRect();
    if (rect.height === 0 || rect.top < viewport.top || rect.top > viewport.bottom) continue;
    const gap = Math.abs(rect.top-line);
    if (gap >= distance) continue;
    nearest = {pane,node,top:rect.top};
    distance = gap;
    if (gap < 4) break;
  }
  return nearest;
}
function restoreCapturedLine(anchor) {
  if (!anchor?.node?.isConnected) return;
  if (anchor.pane === get("reader") && bookCamera.active()) bookCamera.focus(anchor.node,false);
  else anchor.pane.scrollTop += anchor.node.getBoundingClientRect().top - anchor.top;
}

const bookCamera = createBookCamera({
  reader:get("reader"),workspace:get("workspace"),
  onMove:() => closePeek(true,true),
  onForward:(word) => { if (word && !articleReview.active()) rememberReadingWord(word); },
  onUserMove:() => articleReview.pause(),
  adjacent:(direction) => !visitingSource && books.neighbor(material?.id,direction),
  openAdjacent:(id,direction) => {
    if (openMaterial(id)) {
      if (direction < 0) bookCamera.last();
      playEffect(get("book-camera"),[{opacity:.68},{opacity:1}],{duration:210});
      startCurrentPassage();
    }
  },
});
const books = createBooks();
const folios = createReadingFolios({reader:get("reader"),workspace:get("workspace"),passage:get("passage"),
  heading:get("paper-title").closest(".paper-head"),questions:get("questions"),source:get("source")});
function goToSource(node) {
  if (!node) return;
  suspendReadingTracking();
  if (bookCamera.active()) return bookCamera.focus(node);
  node.scrollIntoView({block:"nearest",behavior:"instant"});
}

const appearanceStorage = "judu-reader.appearance";
const appearanceToggle = get("appearance-toggle"), appearanceMenu = get("appearance-menu");
const fontInput = get("reading-size"), widthInput = get("reading-width"), compactInput = get("clock-compact");
const tapePaletteInput = get("tape-palette"), folioInput = get("reading-folios");
function fitReadingFolios() { folios.resize(Number(widthInput.value),fontInput.value); }
function setAppearanceOpen(open, focus = false) {
  appearanceMenu.hidden = !open;
  appearanceToggle.closest(".study-float").toggleAttribute("data-appearance-open",open);
  appearanceToggle.setAttribute("aria-expanded",String(open));
  if (focus) (open ? folioInput : appearanceToggle).focus({preventScroll:true});
}
function applyAppearance(preserveLine = false) {
  const reader = get("reader");
  const line = preserveLine && (reader.scrollTop > 0 || bookCamera.active())
    ? visibleReadingLine() || captureLine(reader,bySentencePosition.values()) : null;
  if (preserveLine) {
    flushReadingPosition();
    suspendReadingTracking();
  }
  if (fontInput.value === "default") reader.style.removeProperty("--reading-size");
  else reader.style.setProperty("--reading-size",fontInput.value+"px");
  reader.style.setProperty("--reading-width",widthInput.value+"px");
  get("study-clock").toggleAttribute("data-compact",compactInput.checked);
  if (folioInput.checked && material) folios.mount(material.id);
  else folios.unmount();
  fitReadingFolios();
  get("reading-size-label").textContent = folioInput.checked ? "纸页缩放" : "正文字号";
  get("reading-width-label").textContent = folioInput.checked ? "纸页宽度" : "正文行宽";
  for (const option of fontInput.options) {
    const isDefault = option.value === "default";
    option.textContent = folioInput.checked
      ? isDefault ? "自动适应" : Math.round(Number(option.value)/18*100) + "%"
      : isDefault ? "随窗口" : option.value;
  }
  if (bookCamera.active()) bookCamera.layout(line?.node);
  restoreCapturedLine(line);
  if (preserveLine) {
    refreshReadingBookmark();
    refreshTapes();
    articleReview.align();
    placePeek();
  }
}
const savedAppearance = readLocal(appearanceStorage,{}) || {};
if ([...fontInput.options].some(({value}) => value === savedAppearance.font)) fontInput.value = savedAppearance.font;
widthInput.value = [...widthInput.options].some(({value}) => value === savedAppearance.width) ? savedAppearance.width : "790";
compactInput.checked = savedAppearance.compact === true;
tapePaletteInput.value = savedAppearance.tapePalette === "part" ? "part" : "original";
folioInput.checked = savedAppearance.folios !== false;
// A cold font load can change line breaks. Repack just once if the first layout used a fallback.
if (document.fonts && !document.fonts.check('18px "Judu Book"')) {
  void Promise.all([document.fonts.load('18px "Judu Book"'),document.fonts.load('600 27px "Judu Book"')]).then(() => {
    if (!folios.active()) return;
    const anchor = visibleReadingLine();
    suspendReadingTracking();
    folios.unmount();
    folios.mount(material.id);
    restoreCapturedLine(anchor);
    refreshReadingBookmark();
    refreshTapes();
    articleReview.align();
    placePeek();
  }).catch(() => {});
}
books.enable(true);
applyAppearance();
appearanceToggle.onclick = () => setAppearanceOpen(appearanceMenu.hidden,appearanceMenu.hidden);
appearanceMenu.onchange = (event) => {
  const reflow = [fontInput,widthInput,folioInput].includes(event.target);
  if (event.target === tapePaletteInput) {
    refreshTapes();
    updateTapeProgress();
    if (activeLookup) renderLookup();
    else if (inspectedSentence) {
      const sentence = bySentence.get(inspectedSentence.dataset.sentence);
      if (sentence) {
        const scroll = get("inspector").scrollTop;
        inspectSentence(sentence);
        get("inspector").scrollTop = scroll;
      }
    }
  } else applyAppearance(reflow);
  const appearance = {font:fontInput.value,width:widthInput.value,compact:compactInput.checked,
    folios:folioInput.checked,tapePalette:tapePaletteInput.value};
  try { localStorage.setItem(appearanceStorage,JSON.stringify(appearance)); } catch {}
};
document.addEventListener("pointerdown",(e) => {
  if (!appearanceMenu.hidden && !appearanceMenu.contains(e.target) && !appearanceToggle.contains(e.target)) setAppearanceOpen(false);
});
appearanceMenu.addEventListener("keydown",(e) => {
  if (e.key === "Escape") setAppearanceOpen(false,true);
});

function captureSplitPosition() {
  const reader = get("reader");
  const inspector = get("inspector");
  return [
    captureLine(reader,lookupWords) || captureLine(reader,bySentencePosition.values()),
    inspector.scrollTop > 0 ? captureLine(inspector,inspector.querySelectorAll("dt, h2, h3, li, p")) : null,
  ];
}
function setAside(width, anchors = []) {
  if (divider.offsetWidth === 0) return;
  const {min,max} = asideLimits();
  const px = Math.min(max,Math.max(min,Math.round(width)));
  const workspace = get("workspace");
  workspace.style.setProperty("--aside",px+"px");
  document.body.style.setProperty("--manuscript-aside",px+"px");
  fitReadingFolios();
  divider.setAttribute("aria-valuemin",String(min));
  divider.setAttribute("aria-valuemax",String(max));
  divider.setAttribute("aria-valuenow",String(px));
  divider.setAttribute("aria-valuetext","详解栏宽 "+px+" 像素");
  anchors.forEach(restoreCapturedLine);
  articleReview.align();
  if (!dividerDrag) placePeek();
}
function rememberAside() {
  asideRatio = get("inspector").offsetWidth / asideLimits().width;
  try { localStorage.setItem(asideStorage,JSON.stringify(asideRatio)); } catch {}
}
function restoreAside() {
  if (typeof asideRatio === "number" && Number.isFinite(asideRatio) && asideRatio > 0) {
    setAside(asideLimits().width*asideRatio);
  } else {
    setAside(get("inspector").offsetWidth);
    get("workspace").style.removeProperty("--aside");
    fitReadingFolios();
  }
}
divider.onpointerdown = (e) => {
  if (e.button !== 0 || dividerDrag) return;
  flushReadingPosition();
  suspendReadingTracking();
  e.preventDefault();
  divider.focus({preventScroll:true});
  dividerDrag = {id:e.pointerId,origin:e.clientX,x:e.clientX,width:get("inspector").offsetWidth,
    anchors:captureSplitPosition()};
  divider.dataset.dragging = "";
  divider.setPointerCapture(e.pointerId);
};
function paintDivider() {
  asideFrame = 0;
  if (dividerDrag) {
    const {width,origin,x,anchors} = dividerDrag;
    setAside(width+origin-x,anchors);
  }
}
divider.onpointermove = (e) => {
  if (dividerDrag?.id !== e.pointerId) return;
  dividerDrag.x = e.clientX;
  if (!asideFrame) asideFrame = requestAnimationFrame(paintDivider);
};
divider.onlostpointercapture = (e) => {
  if (dividerDrag?.id !== e.pointerId) return;
  cancelAnimationFrame(asideFrame);
  paintDivider();
  dividerDrag = null;
  delete divider.dataset.dragging;
  suspendReadingTracking();
  rememberAside();
};
divider.onkeydown = (e) => {
  if (!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
  e.preventDefault();
  flushReadingPosition();
  suspendReadingTracking();
  const {min,max} = asideLimits();
  const width = get("inspector").offsetWidth;
  const next = {ArrowLeft:width+16,ArrowRight:width-16,Home:min,End:max}[e.key];
  setAside(next,captureSplitPosition());
  rememberAside();
};
window.addEventListener("resize",() => {
  if (currentPage !== "read" || dividerDrag) return;
  const line = visibleReadingLine();
  suspendReadingTracking();
  restoreAside();
  fitReadingFolios();
  restoreCapturedLine(line);
  articleReview.align();
  placePeek();
},{passive:true});
