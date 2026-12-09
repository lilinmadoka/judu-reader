"use strict";

const sectionInfo = {
  a: { label: "选词填空", title: "Section A", first: 26, last: 35 },
  b: { label: "长篇匹配", title: "Section B", first: 36, last: 45 },
  c1: { label: "仔细阅读 · 第一篇", title: "Passage One", first: 46, last: 50 },
  c2: { label: "仔细阅读 · 第二篇", title: "Passage Two", first: 51, last: 55 },
  reading: { label: "文章精读", title: "Reading" },
};
const samplePaper = BUILTIN_PAPERS.find((paper) => paper.sections.c2?.embeddedSample) || BUILTIN_PAPERS[0];
const sampleId = samplePaper.id + ":" + (samplePaper.sections.c2?.embeddedSample ? "c2" : Object.keys(samplePaper.sections)[0]);
const paperIdPattern = /^cet4_(20\d{2})_(0[1-9]|1[0-2])_([1-3])$/;
const catalogueIdPattern = /^cet4_(20\d{2})_(0[1-9]|1[0-2])_([1-3])(?:-([1-3]))?$/;
const articleIdPattern = /^article_[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const builtinPapers = new Map(BUILTIN_PAPERS.map((paper) => [paper.id, paper]));
const importStorage = "judu-reader.imported-papers.v1";
const readingStorage = "judu-reader.reading.v1";
const maximumFileSize = 1024 * 1024;

function readingLanguage(value = "en") {
  try { return Intl.getCanonicalLocales(value)[0] || "en"; }
  catch { return null; }
}

const isEnglishLanguage = (language) => !language || language === "en" || language.startsWith("en-");
const targetLanguage = (target) => target.language || getMaterial(target.materialId)?.language || "en";
const languageLabel = (language) => {
  try { return new Intl.DisplayNames(["zh-CN"],{type:"language"}).of(language); }
  catch { return language; }
};

function readLocal(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function decodeContextEntry(entry) {
  if (!entry || typeof entry.head !== "string" || typeof entry.meaning !== "string") return null;
  return Object.fromEntries(["head","meaning","pos","use","confusion","morph","ipa","sense"]
    .filter((key) => typeof entry[key] === "string" && entry[key].length <= 10000)
    .map((key) => [key,entry[key]]));
}

function decodeContextMap(entries) {
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) return {};
  return Object.fromEntries(Object.entries(entries).flatMap(([key,entry]) => {
    const item = decodeContextEntry(entry);
    return item ? [[key,item]] : [];
  }));
}

function decodePaperPack(raw, libraryPack = false) {
  const fail = (path, message) => { throw new Error(path + " " + message); };
  const object = (value, path) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "应为对象。");
    return value;
  };
  const string = (value, path, optional = false) => {
    if (optional && value == null) return "";
    if (typeof value !== "string" || (!optional && !value.trim()) || value.length > 10000) {
      fail(path, "应为有效文本。");
    }
    return value.trim();
  };
  const list = (value, path, count, optional = false) => {
    if (optional && value == null) return [];
    if (!Array.isArray(value) || value.length > count) fail(path, "应为列表，最多 " + count + " 项。");
    return value;
  };
  object(raw,"文件");
  const modern = raw.format === "judu-reading" && raw.version === 2;
  if (!modern && (raw.format !== "judu-cet4" || raw.version !== 1)) {
    fail("文件", "支持 judu-reading 第 2 版、judu-cet4 第 1 版和 judu-library 资料包。");
  }
  const paper = object(raw.paper,"paper");
  const id = string(paper.id,"paper.id");
  const identity = modern ? null : id.match(libraryPack ? catalogueIdPattern : paperIdPattern);
  if (id.length > 90 || (!identity && !articleIdPattern.test(id))) {
    fail("paper.id", "四级真题用 cet4_2026_12_1 这样的编号，自选文章用 article_example。");
  }
  const title = identity && !(libraryPack && paper.title)
    ? identity[1] + "年" + Number(identity[2]) + "月 · 第" + "一二三"[Number(identity[3]) - 1] + "套"
    : string(paper.title,"paper.title");
  const sourceNote = string(paper.sourceNote,"paper.sourceNote",true);
  const language = modern ? readingLanguage(string(paper.language,"paper.language")) : "en";
  if (!language) fail("paper.language","请用语言代码，如 en、ja、fr 或 es。");
  const category = modern ? string(paper.category,"paper.category",true) : "";
  const sections = {};
  for (const row of list(raw.sections,"sections",4)) {
    object(row,"篇章");
    const key = row.type;
    if (typeof key !== "string" || !Object.hasOwn(sectionInfo,key) || Object.hasOwn(sections,key)) {
      fail("sections", "type 应为 a、b、c1、c2 或 reading，且不能重复。");
    }
    if (Boolean(identity) === (key === "reading")) fail("sections","自选文章用 reading，四级真题用 a、b、c1 或 c2。");
    const path = sectionInfo[key].label;
    let paragraph = 0;
    const paragraphLabels = new Map();
    const sentences = list(row.sentences,path + " sentences",160).map((value,index) => {
      const tag = path + " 第 " + (index + 1) + " 句";
      const s = object(value,tag);
      if (s.id !== "s" + (index + 1)) fail(tag,"id 必须从 s1 连续编号。");
      if (!Number.isInteger(s.paragraph) || s.paragraph < 1 ||
          s.paragraph < paragraph || s.paragraph > paragraph + 1) fail(tag,"段号需从 1 开始连续递增。");
      paragraph = s.paragraph;
      const en = modern ? string(s.text,tag + " text") : string(s.en,tag + " en");
      const displayEn = string(s.displayEn,tag + " displayEn",true);
      if (key === "a" && !displayEn) fail(tag,"选词填空需要带原卷空格的 displayEn。");
      const paragraphLabel = string(s.paragraphLabel,tag + " paragraphLabel",true);
      if (key === "b") {
        const expected = String.fromCharCode(64 + paragraph);
        if (paragraph > 26 || paragraphLabel !== expected) fail(tag,"匹配题的段落字母须与原题段序对应。");
        paragraphLabels.set(paragraph,paragraphLabel);
      }
      const chunks = list(s.chunks,tag + " chunks",30,true).map((c) => {
        object(c,tag + " 意群");
        return {en:string(modern ? c.text : c.en,tag + " 意群原文"),zh:string(c.zh,tag + " 意群 zh")};
      });
      const phrases = list(s.phrases,tag + " phrases",30,true).map((p) => {
        object(p,tag + " 词语");
        const sense = string(p.sense,tag + " sense",true);
        return {text:string(p.text,tag + " text"),meaning:string(p.meaning,tag + " meaning"),
          sense, explanation:string(p.explanation,tag + " explanation",true)};
      });
      return {id:s.id,paragraph,paragraphLabel,en,displayEn,chunks,phrases,
        literal:string(s.literal,tag + " literal",true),zh:string(s.zh,tag + " zh",true),
        grammar:string(s.grammar,tag + " grammar",true),gist:string(s.gist,tag + " gist",true),
        trap:string(s.trap,tag + " trap",true),
        steps:list(s.steps,tag + " steps",20,true).map((step) => string(step,tag + " step"))};
    });
    if (!sentences.length) fail(path,"原文不能为空。");
    const {first,last} = sectionInfo[key];
    const wordBank = key === "a" ? list(row.wordBank,path + " wordBank",15).map((word,index) => {
      object(word,"词库");
      if (word.letter !== "ABCDEFGHIJKLMNO"[index]) fail("wordBank","须按 A 到 O 顺序填写。");
      return {letter:word.letter,word:string(word.word,"wordBank.word")};
    }) : [];
    if (key === "a") {
      const blanks = sentences.flatMap((s) => [...s.displayEn.matchAll(/___(\d+)___/g)].map((m) => Number(m[1])));
      if (wordBank.length !== 15 || blanks.length !== 10 || blanks.some((n,i) => n !== first + i)) {
        fail(path,"须保留 ___26___ 到 ___35___ 及 A–O 共 15 个选项。");
      }
    }
    const questionIds = new Set();
    const questions = list(row.questions,path + " questions",modern ? 60 : key === "reading" ? 0 : 10,key === "reading").map((q,index) => {
      const number = first + index;
      const tag = path + " 第 " + (modern ? index+1 : number) + " 题";
      object(q,tag);
      if (modern ? typeof q.id !== "string" || !/^\d{1,3}$/.test(q.id) || questionIds.has(q.id) : q.id !== String(number)) {
        fail(tag,"id 应为不重复的原题数字编号字符串。");
      }
      questionIds.add(q.id);
      const kind = modern ? q.kind || "choice" : "choice";
      if (!["choice","text"].includes(kind)) fail(tag,"kind 应为 choice 或 text。");
      let options;
      if (kind === "text") options = [];
      else if (key === "a") options = wordBank.map(({letter,word}) => [letter,word]);
      else if (key === "b") options = [...paragraphLabels.values()].map((letter) => [letter,"Paragraph " + letter]);
      else {
        options = list(q.options,tag + " options",modern ? 8 : 4).map((option,i) => {
          if (!Array.isArray(option) || option[0] !== "ABCDEFGH"[i]) fail(tag,"选项须从 A 开始顺序排列。");
          return [option[0],string(option[1],tag + " 选项"),string(option[2],tag + " 选项译文",true)];
        });
        if (modern ? options.length < 2 : options.length !== 4) fail(tag,modern ? "选择题需有 2–8 个选项。" : "需要四个选项。");
      }
      let answer = q.answer ?? null;
      if (answer !== null && kind === "text") answer = string(answer,tag + " 参考答案");
      else if (answer !== null && !options.some(([letter]) => letter === answer)) fail(tag,"答案须为已有选项字母或 null。");
      const evidence = list(q.evidence,tag + " evidence",25,true);
      if (evidence.some((id) => !sentences.some((s) => s.id === id))) fail(tag,"证据句编号在该篇中找不到。");
      return {id:q.id,kind,prompt:key === "a" ? "Blank " + number : string(q.prompt,tag + " prompt"),
        zh:string(q.zh,tag + " 题干译文",true),
        options,answer,evidence,explanation:string(q.explanation,tag + " explanation",true)};
    });
    if (key !== "reading" && questions.length !== last - first + 1) fail(path,"题号必须完整覆盖 " + first + "–" + last + "。");
    const glossary = list(row.dictionary,path + " dictionary",200,true).map((value,index) => {
      const tag = path + " 第 " + (index + 1) + " 个词条";
      const term = object(value,tag);
      const head = string(term.head,tag + " head");
      const senses = list(term.senses,tag + " senses",8).map((sense) => {
        if (!Array.isArray(sense) || sense.length !== 4) fail(tag,"每个义项须包含词性、中文常用义、英文定义和独立例句。");
        return sense.map((value,i) => string(value,tag + " 义项",i >= 2));
      });
      if (!senses.length) fail(tag,"至少需要一个常用义项。");
      return {head,senses,ipa:string(term.ipa,tag + " ipa",true),
        reading:string(term.reading,tag + " reading",true),
        morph:string(term.morph,tag + " morph",true),
        forms:list(term.forms,tag + " forms",20,true).map((form) => string(form,tag + " 词形"))};
    });
    sections[key] = {
      englishTitle:string(modern ? row.originalTitle : row.englishTitle,path + " 原文标题",true),title:string(row.title,path + " title",true),
      language,
      sentences,questions,wordBank,glossary,
      sourceOnly:!sentences.some((s) => s.literal || s.zh || s.grammar || s.gist || s.steps.length || s.chunks.length || s.phrases.length),
    };
    if (libraryPack) {
      for (const name of ["phrases","words"]) {
        if (row[name]) sections[key][name] = decodeContextMap(row[name]);
      }
      for (const name of ["overrides","occurrenceOverrides"]) {
        if (row[name]) sections[key][name] = Object.fromEntries(sentences
          .filter(({id}) => Object.hasOwn(row[name],id))
          .map(({id}) => [id,decodeContextMap(row[name][id])]));
      }
    }
  }
  if (!Object.keys(sections).length && !libraryPack) fail("sections","至少需有一个篇章。");
  const verificationNotes = list(raw.verificationNotes,"verificationNotes",30,true)
    .map((note) => string(note,"verificationNotes"));
  const extra = libraryPack ? {
    related:list(paper.related,"paper.related",4,true).filter((id) => typeof id === "string" && catalogueIdPattern.test(id)),
    sharedNote:string(paper.sharedNote,"paper.sharedNote",true),
  } : {};
  return {id,title,sourceNote,verificationNotes,sections,...(category ? {category} : {}),...extra};
}

function paperCatalogue() {
  const papers = new Map(builtinPapers);
  for (const paper of [...readLocal(importStorage,[]),...storedPapers.values()]) {
    const base = builtinPapers.get(paper.id);
    const existing = papers.get(paper.id);
    papers.set(paper.id,{...base,...existing,...paper,sections:{...existing?.sections,...paper.sections}});
  }
  return papers;
}

function getMaterial(id) {
  const [paperId,key] = id.split(":");
  const paper = catalogue.get(paperId);
  const section = paper?.sections[key];
  if (!section) return null;
  return { ...(section.embeddedSample ? sampleMaterial : section),
    language:section.language || "en",exam:paper.title,info:sectionInfo[key],key,id,paper,verificationNotes:section.verificationNotes || [] };
}

function importedDictionary(material) {
  const entries = new Map();
  for (const term of material?.glossary || []) {
    for (const form of [term.head,...term.forms]) entries.set(norm(form),term);
  }
  return entries;
}

function validReadingMaterialId(id) {
  return typeof id === "string" && id.length < 100 &&
    /^(?:cet4_20\d{2}_\d{2}_[1-3](?:-[1-3])?|article_[a-z0-9]+(?:[-_][a-z0-9]+)*):(?:a|b|c1|c2|reading)$/.test(id);
}
