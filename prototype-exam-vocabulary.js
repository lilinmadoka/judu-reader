"use strict";

const englishReviewForm = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/;
const titleCaseReviewForm = /^[A-Z][a-z]/;
const commonExamAbbreviations = new Set(["AI","CEO","DNA","GDP","GPS","ID","IQ","IT","PC","TV","VR"]);
const ordinaryCapitalizedWords = new Set([
  "I","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday",
  "January","February","March","April","May","June","July","August","September","October","November","December",
  "American","British","Chinese","English","French","German","Italian","Japanese","Spanish",
]);
const beforeNameWords = new Set(["a","an","and","as","at","by","during","for","from","in","of","on","the","to","when","while","with"]);
let cet4ReadingEvidence;

function startsExamSentence(text,index) {
  const prefix = text.slice(0,index);
  if (/^(?:[\s"'“‘(\[]*)$/.test(prefix)) return true;
  return /[.!?]["'”’)\]]*\s+["'“‘(\[]*$/.test(prefix) &&
    !/\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|St|Sen|Sgt)\.\s*$/i.test(prefix);
}

function properNameSense(pos,meaning) {
  return /专有名词|专名|人名|姓氏|地名|国名/.test(pos || "") ||
    /^(?:\[|【|（|\()?(?:专有名词|专名|人名|姓氏|地名|国名)(?:\b|[）)\]】：:，,\s]|$)/.test(meaning || "");
}

function properNameEntry(item) {
  return Boolean(item?.senses?.length && item.senses.every(([pos,meaning]) => properNameSense(pos,meaning)));
}

function cet4CorpusEvidence() {
  if (cet4ReadingEvidence) return cet4ReadingEvidence;
  const words = new Set(), sources = new Set(), midSentenceTitles = new Set(), initialWords = new Map();
  function collect(line) {
    if (!line || sources.has(line)) return;
    sources.add(line);
    for (const {text,char} of tokensFor(line)) {
      if (!englishReviewForm.test(text)) continue;
      const form = norm(text);
      if (text === text.toLowerCase() || ordinaryCapitalizedWords.has(text) || commonExamAbbreviations.has(text)) words.add(form);
      else if (titleCaseReviewForm.test(text)) {
        if (startsExamSentence(line,char)) initialWords.set(form,text);
        else midSentenceTitles.add(form);
      }
    }
  }
  for (const paper of builtinPapers.values()) {
    if (!paper.pdf || !paper.id.startsWith("cet4_")) continue;
    for (const [sectionKey,stored] of Object.entries(paper.sections)) {
      const section = stored.embeddedSample ? sampleMaterial : stored;
      for (const sentence of section.sentences) collect(displaySentence(sentence));
      for (const {word} of section.wordBank || []) collect(word);
      for (const question of section.questions || []) {
        collect(question.prompt);
        if (sectionKey.startsWith("c")) for (const [,english] of question.options) collect(english);
      }
    }
  }
  for (const [form,text] of initialWords) {
    if (words.has(form) || midSentenceTitles.has(form)) continue;
    const entry = offlineEntry(text,form);
    if (entry && !properNameEntry(entry)) words.add(form);
  }
  cet4ReadingEvidence = {words,sources,midSentenceTitles};
  return cet4ReadingEvidence;
}

function examReviewRangeIncludes(four,six,range) {
  if (range === "cet4") return four;
  if (range === "cet6") return four || six;
  return six && !four;
}

function reviewWordInRange(word,range = readerSettings.reviewRange) {
  if (range === "all") return true;
  const form = norm(word);
  if (/^[A-Z]{2,}$/.test(word) && !commonExamAbbreviations.has(word)) return false;
  return examReviewRangeIncludes(CET4_WORDS.has(form) || cet4CorpusEvidence().words.has(form),CET6_WORDS.has(form),range);
}

function reviewTargetInRange(target,range = readerSettings.reviewRange) {
  if (target.analysisAnchor || range === "all" || !isEnglishLanguage(targetLanguage(target))) return true;
  const visible = tokensFor(target.text);
  if (!visible.length || visible.some(({text}) => !englishReviewForm.test(text))) return false;
  const item = dictionaryEntry(target);
  if (properNameSense(target.entry?.pos,target.entry?.meaning) || properNameEntry(item)) return false;

  const evidence = cet4CorpusEvidence();
  let sourceWords;
  const wordsInSource = () => sourceWords ??= tokensFor(target.sourceText);
  if (/[A-Z]/.test(target.text)) {
    const text = target.contextOnly ? target.text : target.sourceText;
    const sourceWordList = target.contextOnly ? visible : wordsInSource();
    const offset = target.contextOnly ? 0 : target.start;
    for (const [index,{text:surface}] of visible.entries()) {
      if (ordinaryCapitalizedWords.has(surface) || commonExamAbbreviations.has(surface)) continue;
      if (/^[A-Z]{2,}$/.test(surface)) return false;
      if (!titleCaseReviewForm.test(surface)) continue;
      const token = sourceWordList[offset+index];
      if (!token || !startsExamSentence(text,token.char)) return false;
      const form = norm(surface);
      if (evidence.midSentenceTitles.has(form) && !evidence.words.has(form)) return false;
      const next = sourceWordList[offset+index+1];
      if (next && titleCaseReviewForm.test(next.text) && !ordinaryCapitalizedWords.has(next.text) &&
          !beforeNameWords.has(form) && !text.slice(token.char+surface.length,next.char).trim()) return false;
    }
  }

  const forms = [target.text,target.entry?.head,item?.head,...(item?.variants || []).map(({head})=>head)]
    .filter(Boolean).map(norm);
  const fromPaper = evidence.sources.has(target.sourceText) && (target.contextOnly ?
    wordsInSource().some(({char},index,list) => {
      const last = list[index+visible.length-1];
      return last && norm(target.sourceText.slice(char,last.char+last.text.length)) === forms[0];
    }) : (() => {
      const first = wordsInSource()[target.start], last = wordsInSource()[target.end];
      return first && last && norm(target.sourceText.slice(first.char,last.char+last.text.length)) === forms[0];
    })());
  const four = fromPaper || forms.some((form) => CET4_WORDS.has(form) || evidence.words.has(form));
  return examReviewRangeIncludes(four,forms.some((form)=>CET6_WORDS.has(form)),range);
}
