"use strict";

const readingExample = {
  format:"judu-reading",version:2,
  paper:{id:"article_ja_library_demo",title:"図書館の利用案内",language:"ja",category:"日语阅读",sourceNote:"原创格式示例"},
  verificationNotes:[],
  sections:[{type:"reading",originalTitle:"図書館の利用案内",
    sentences:[{id:"s1",paragraph:1,text:"図書館では、本を借りることができます。",
      chunks:[{text:"図書館では",zh:"在图书馆"},{text:"本を借りることができます",zh:"可以借书"}],
      grammar:"では标出场所和话题，を标记宾语，「动词基本形＋ことができる」表示能够做某事。",
      steps:["先找句末「できます」，再看前面作为整体的「本を借りること」。"],
      trap:"「こと」在这里起名词化作用，中文可按整个结构处理。",
      literal:"在图书馆，可以借书。",
      phrases:[{text:"借りることができます",meaning:"可以借",explanation:"借りる是动词基本形，后接ことができます。"}]}],
    dictionary:[{head:"借りる",forms:["借りる","借り"],reading:"かりる",morph:"「借りる」是一段动词，ます形为「借ります」。",
      senses:[["动词","借入；租用","物を一時的に使わせてもらう。","友達から傘を借ります。"]]}],questions:[]}],
};

const importPromptHeader = `请将我上传的照片、PDF、讲义或文字转换为「句读」可导入的 UTF-8 JSON，给我可下载的 .json 文件。文件只放标准 JSON。识别时按页码忠实抄录原文、标点、段落、题干和选项，分析另写。辨认不清、缺页或顺序不确定时先问我；可定位的小疑点写进 verificationNotes。无法核实答案时填 null，保留原文，勿添造原文、题目或题号。

逐句写精读。每篇的句号编号从 s1 开始，段号从 1 起，同段同号。chunks 按原文顺序切成可对照的意群，逐段译意。grammar 说明主干、修饰、指代及逻辑，steps 说明按什么顺序读，trap 标出真实易误读处。literal 保留句子信息、否定、范围与逻辑；zh 可另给通顺译文。phrases 每项写 text、meaning，可附 explanation，仅在这里讲这个表达在本句的意义和用法；text 尽量逐字出现在原句中，方便定位和贴纸复习。dictionary 放常用义和独立例句，避免提前给出原句含义，包含 head、forms、reading（如日语假名）、ipa、morph（有把握的词根词缀或活用）等可用信息。senses 是 ["词性","常见中文义","该语言的简明释义","独立例句"] 的数组，后两项不确定就用空字符串。只填有依据的信息。不要生成复习状态或学习记录。`;
const genericImportInstructions = `【通用文章、教材、雅思、日语考试及其他阅读材料】
使用 {"format":"judu-reading","version":2,"paper":{...},"sections":[...],"verificationNotes":[]}。paper.id 用 article_ 加唯一的小写英文、数字或连字符标识，补录时沿用原编号。paper.title 用资料标题，paper.language 用语言代码（en、ja、fr、es、de 等），category 可填「雅思阅读」「日语教材」等，sourceNote 写来源及页码。每个对象只放一篇 type 为 reading 的篇章。原文标题用 originalTitle，每句原文用 text，意群原文也用 text。可选中文译文用 zh。
原有题目写在 questions。id 是原题数字编号的字符串（可从 14 等任意编号开始）；prompt 是原文，zh 是中文题意。单选、判断和有明确选项的匹配题用 kind:"choice"，options 从 A 开始按原顺序写 2–8 个 [字母,原选项,中文译文]；TRUE/FALSE/NOT GIVEN 或 YES/NO/NOT GIVEN 可按原题顺序映射为 A/B/C。简答、填空及选项超过 8 个的匹配题用 kind:"text"，填原题要求和参考答案文本，无须 options，作答后供手动对照。answer 是选项字母、参考答案文本或 null；evidence 是本篇句子 ID 数组；explanation 说明答案依据。缺失题目留空；无题目写 questions:[]。`;
const cetImportInstructions = `【四级真题】
用 {"format":"judu-cet4","version":1,"paper":{"id":"cet4_YYYY_MM_N","sourceNote":"资料来源"},"verificationNotes":[],"sections":[...]}，月份为两位，套别 1–3。a 选词填空 26–35、b 长篇匹配 36–45、c1 仔细阅读 46–50、c2 仔细阅读 51–55；每个收录部分的题号必须完整。句子原文和 chunks 的原文用 en。选词填空用 displayEn 保留 ___26___ 至 ___35___，wordBank 为按 A–O 排序的 {letter,word} 数组；en 仅在答案可靠时填全。长篇匹配逐句用 paragraphLabel 记录 A、B、C…；a、b 的选项由程序生成。仔细阅读 options 为从 A 到 D 的 [字母,原选项,中文译文]。questions 每题含字符串 id、prompt、zh，可附 answer、evidence 和 explanation。套别不明或所拍篇章题号不全时，将已读得到的材料按通用格式保存。`;
const importPromptFooter = `有多篇、多个语言或多套试卷时，各自建成独立对象，再包装进 {"format":"judu-library","version":1,"title":"资料合集名","papers":[...]}，各篇编号保持唯一。每篇最多 160 句，长文可以在原段末分成多篇并加标题与页码。单篇或单套文件上限 1 MB，合包上限 80 MB。输出前核对原文顺序、句子和题号、证据引用、语言代码以及 JSON 语法，然后给我下载文件。`;

function currentImportPrompt() {
  const mode = get("import-format").value;
  const advice = mode === "ielts" ? "本次优先提取雅思阅读原文、题干、作答要求和实际题型。" : "";
  return [importPromptHeader,advice,mode === "cet4" ? cetImportInstructions : genericImportInstructions,
    mode === "cet4" ? genericImportInstructions : "可导入实例（示例仅说明格式，不要把示例加进我的文件）：\n"+JSON.stringify(readingExample,null,2),
    importPromptFooter].filter(Boolean).join("\n\n");
}

const storedPapers = new Map();
const pdfPreviews = new WeakMap();
const libraryFileLimit = 80 * 1024 * 1024;
let libraryDatabase;

function openLibraryDatabase() {
  return libraryDatabase ??= new Promise((resolve,reject) => {
    const request = indexedDB.open(importStorage,1);
    request.onupgradeneeded = () => request.result.createObjectStore("papers",{keyPath:"id"});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("试卷库正在被其他窗口使用。"));
  }).catch((error) => {
    libraryDatabase = undefined;
    throw error;
  });
}

function paperPdfHref(paper) {
  if (!paper.pdfFile) return get("library").dataset.archive + encodeURIComponent(paper.pdf);
  if (!pdfPreviews.has(paper.pdfFile)) pdfPreviews.set(paper.pdfFile,URL.createObjectURL(paper.pdfFile));
  return pdfPreviews.get(paper.pdfFile);
}

async function loadStoredPapers() {
  if (!globalThis.indexedDB) return;
  const database = await openLibraryDatabase();
  const papers = await new Promise((resolve,reject) => {
    const request = database.transaction("papers").objectStore("papers").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  for (const paper of papers) storedPapers.set(paper.id,paper);
}

function collectNewPapers(incoming,previous) {
  const result = new Map(previous.map((paper) => [paper.id,paper]));
  const legacy = new Map(readLocal(importStorage,[]).map((paper) => [paper.id,paper]));
  const changed = new Map();
  let added = 0;
  let originals = 0;
  let supplemented = 0;
  for (const paper of incoming) {
    const base = builtinPapers.get(paper.id);
    const before = result.get(paper.id);
    const sections = {...before?.sections};
    let modified = false;
    for (const [key,section] of Object.entries(paper.sections)) {
      const current = sections[key] || legacy.get(paper.id)?.sections[key] || base?.sections[key];
      if (current && !(current.sourceOnly && !section.sourceOnly)) {
        const updated = supplementQuestions(current,section);
        if (updated) {
          sections[key] = updated;
          supplemented++;
          modified = true;
        }
        continue;
      }
      sections[key] = {...section,sourceNote:paper.sourceNote,verificationNotes:paper.verificationNotes};
      added++;
      modified = true;
    }
    if (paper.pdfFile && !(before?.pdfFile || base?.pdf)) {
      originals++;
      modified = true;
    }
    if (!modified) continue;
    const next = {...before,id:paper.id,title:paper.title,sections,...(paper.category ? {category:paper.category} : {})};
    if (paper.pdfFile && !base?.pdf && !before?.pdfFile) {
      next.pdf = paper.pdf;
      next.pdfFile = paper.pdfFile;
    }
    if (!base?.related && paper.related?.length) next.related = paper.related;
    if (!base?.sharedNote && paper.sharedNote) next.sharedNote = paper.sharedNote;
    result.set(paper.id,next);
    changed.set(paper.id,next);
  }
  return {papers:[...result.values()],changed:[...changed.values()],added,originals,supplemented};
}

function supplementQuestions(current,incoming) {
  if (!current.questions?.length) return null;
  const incomingQuestions = new Map(incoming.questions.map((question) => [question.id,question]));
  let modified = false;
  const questions = current.questions.map((question) => {
    const supplement = incomingQuestions.get(question.id);
    if (!supplement || question.prompt !== supplement.prompt) return question;
    const zh = question.zh || supplement.zh;
    const options = question.options.map(([letter,en,translated]) => {
      const match = supplement.options.find(([key,text]) => key === letter && text === en);
      const translation = translated || match?.[2];
      if (!translated && translation) {
        modified = true;
        return [letter,en,translation];
      }
      return translated === undefined ? [letter,en] : [letter,en,translated];
    });
    if (!question.zh && zh) modified = true;
    return {...question,zh,options};
  });
  return modified ? {...current,questions} : null;
}

async function storeLibrary(incoming,allowSmallFallback) {
  let database;
  try {
    database = await openLibraryDatabase();
  } catch {
    if (!allowSmallFallback) throw new Error("这个浏览器的本地资料库无法打开，请用已安装的句读网页版导入整库。");
    const change = collectNewPapers(incoming,readLocal(importStorage,[]));
    localStorage.setItem(importStorage,JSON.stringify(change.papers));
    return change;
  }
  const change = await new Promise((resolve,reject) => {
    const transaction = database.transaction("papers","readwrite");
    const store = transaction.objectStore("papers");
    const request = store.getAll();
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error || request.error);
    request.onsuccess = () => {
      result = collectNewPapers(incoming,request.result);
      for (const paper of result.changed) store.put(paper);
    };
  });
  for (const paper of change.papers) storedPapers.set(paper.id,paper);
  return change;
}

function decodeLibrary(raw) {
  if (raw.format !== "judu-library") return [decodePaperPack(raw)];
  if (raw.version !== 1 || !Array.isArray(raw.papers) || !raw.papers.length || raw.papers.length > 200) {
    throw new Error("资料包应为 judu-library 第 1 版，含 1–200 份阅读材料。");
  }
  const used = new Set();
  return raw.papers.map((item) => {
    const paper = decodePaperPack(item,true);
    if (used.has(paper.id)) throw new Error("资料包里出现重复编号 " + paper.id + "。");
    used.add(paper.id);
    if (item.original) {
      const {name,base64} = item.original;
      if (!catalogueIdPattern.test(paper.id) ||
          typeof name !== "string" || !/^cet4_20\d{2}_\d{2}_[1-3](?:-[1-3])?\.pdf$/.test(name) ||
          typeof base64 !== "string" || !base64.startsWith("JVBERi0") || base64.length > 16 * 1024 * 1024) {
        throw new Error(paper.title + " 的整卷 PDF 无法识别。");
      }
      const bytes = Uint8Array.from(atob(base64),(character) => character.charCodeAt(0));
      paper.pdf = name;
      paper.pdfFile = new Blob([bytes],{type:"application/pdf"});
    }
    if (!paper.pdfFile && !Object.keys(paper.sections).length) {
      throw new Error(paper.title + " 没有可导入的内容。");
    }
    return paper;
  });
}

async function readTransferFile(file,limit) {
  if (!/\.json$/i.test(file.name)) {
    const sourceFile = /\.(?:pdf|png|jpe?g|heic|webp|docx?|txt)$/i.test(file.name);
    throw new Error(sourceFile ? "这份原始资料需要先转成句读 JSON。可点「手里只有 PDF 或照片？」查看做法。" :
      "请选择句读的 .json 文件，或把 AI 给出的 JSON 直接粘贴进来。");
  }
  if (file.size > limit) throw new Error("这份文件超过 "+Math.round(limit/1024/1024)+" MB。请把资料拆成几份再导入。");
  let contents;
  try { contents = (await file.text()).trim(); }
  catch { throw new Error("文件没有读出来。请重新下载，或把文件移到本机后再试。"); }
  const fenced = contents.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  try { return JSON.parse(fenced?.[1] ?? contents); }
  catch { throw new Error("JSON 不完整或有格式错误。请重新下载完整文件，粘贴时带上最外层的大括号。"); }
}

function backupSnapshot() {
  return {format:"judu-study-backup",version:1,createdAt:new Date().toISOString(),reading:readingSnapshot(),books:books.snapshot(),studyDays:studyLog.snapshot()};
}

function decodeReadingBackup(raw) {
  const error = () => { throw new Error("这份文件不是可用的句读学习记录备份。"); };
  if (raw?.format !== "judu-study-backup" || raw.version !== 1 || !raw.reading ||
      typeof raw.reading !== "object" || Array.isArray(raw.reading)) error();
  const reading = raw.reading;
  const validId = validReadingMaterialId;
  const list = (name) => {
    const value = reading[name] ?? [];
    if (!Array.isArray(value) || value.length > 50000) error();
    return value;
  };
  const pairs = (name,validate) => list(name).map((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2 || !validate(...pair)) error();
    return pair;
  });
  const text = (value,max = 10000) => typeof value === "string" && value.length > 0 && value.length <= max;
  function validAnalysisAnchor(mark) {
    if (mark.analysisAnchor === undefined) return true;
    const anchor = mark.analysisAnchor;
    return mark.contextual && anchor && typeof anchor.field === "string" && /^[a-z0-9-]{1,48}$/.test(anchor.field) &&
      Number.isInteger(anchor.start) && Number.isInteger(anchor.end) && anchor.start >= 0 && anchor.end <= 10000 &&
      anchor.end - anchor.start === mark.text.length;
  }
  function validMark(mark) {
    if (!mark || !validId(mark.materialId) || typeof mark.sentence !== "string" ||
        !/^(?:s\d+|bank-[A-O]|q-\d{1,3}(?:-[A-H])?)$/.test(mark.sentence) ||
        !text(mark.sourceText) || !text(mark.text) || !text(mark.cardKey) ||
        !Number.isInteger(mark.start) || !Number.isInteger(mark.end) ||
        (mark.language !== undefined && (typeof mark.language !== "string" || !readingLanguage(mark.language))) ||
        mark.start < 0 || mark.end < mark.start || mark.end >= tokensFor(mark.sourceText,targetLanguage(mark)).length ||
        (mark.contextOnly && !mark.contextual) || !validAnalysisAnchor(mark)) return false;
    return !mark.entry || decodeContextEntry(mark.entry);
  }
  function cleanMark(mark) {
    const {materialId,sentence,sourceText,start,end,text,cardKey,contextOnly,contextual,entry,tapePart,language,analysisAnchor} = mark;
    return {materialId,sentence,sourceText,start,end,text,cardKey,contextOnly:Boolean(contextOnly),
      contextual:Boolean(contextual),entry:entry ? decodeContextEntry(entry) : undefined,
      ...(language ? {language:readingLanguage(language)} : {}),
      ...(analysisAnchor ? {analysisAnchor:{field:analysisAnchor.field,start:analysisAnchor.start,end:analysisAnchor.end}} : {}),
      ...(Object.hasOwn(tapeParts,tapePart) ? {tapePart} : {})};
  }
  const checkedMarks = pairs("marks",(key,mark) => validMark(mark) && key === markKey(mark))
    .map(([key,mark]) => {
      const restored = cleanMark(mark);
      const parts = mark.mergeParts;
      if (parts !== undefined) {
        if (!Array.isArray(parts) || parts.length !== 2 || parts.some((part) =>
          !validMark(part) || part.contextual || part.materialId !== mark.materialId ||
          part.sentence !== mark.sentence || part.sourceText !== mark.sourceText) ||
          parts[0].start !== mark.start || parts[1].end !== mark.end || parts[0].end + 1 !== parts[1].start) error();
        restored.mergeParts = parts.map(cleanMark);
      }
      return [key,restored];
    });
  const checkedChoices = pairs("choices",(id,value) => validId(id) && value && typeof value === "object" &&
    !Array.isArray(value) && Object.entries(value).every(([question,answer]) =>
      /^\d{1,3}$/.test(question) && typeof answer === "string" && answer.length <= 200));
  const progress = Object.fromEntries(["finished","startedPassages","closeReadPassages"].map((name) => {
    const values = list(name);
    if (values.some((id) => !validId(id))) error();
    return [name,values];
  }));
  const resumeEntries = list("readingPositions");
  const readingPositions = decodeReadingPositions(resumeEntries);
  if (readingPositions.length !== resumeEntries.length) error();
  return {last:validId(reading.last) ? reading.last : "",marks:checkedMarks,choices:checkedChoices,
    reviewMemory:decodeReviewMemory(reading.reviewMemory),reviewConfusions:decodeReviewConfusions(reading.reviewConfusions),
    wordLearning:decodeWordLearning(reading.wordLearning),wordIgnores:decodeWordLearning(reading.wordIgnores,{pairs:true}),
    discriminationAttempts:decodeDiscriminationAttempts(reading.discriminationAttempts),
    reviewActivity:decodeReviewActivity(reading.reviewActivity),studyDays:decodeStudyDays(raw.studyDays),
    ratings:pairs("ratings",(key,rating) => text(key) && Object.hasOwn(schedule,rating)),
    dueDates:pairs("dueDates",(key,date) => text(key) && Number.isFinite(date)),readingPositions,...progress};
}

function restoreReadingBackup(raw) {
  const incoming = decodeReadingBackup(raw);
  const last = learningState.restore(incoming,{
    last:readerArticleId || material.id,
    exists:(id)=>Boolean(getMaterial(id)),
    restoreBooks:()=>books.restoreBackup(raw.books),
  });
  studyLog.restore(incoming.studyDays);
  const bookArticle = books.last();
  readerArticleId = bookArticle && getMaterial(bookArticle) ? bookArticle : last;
  visitingSource = false;
  savedReadingScroll = 0;
  renderMaterial(readerArticleId);
  renderLibrary();
  studyHome.render(currentPage);
  refreshAnchorButton();
}

function downloadBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backupSnapshot())],{type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "句读学习记录-" + new Date().toISOString().slice(0,10) + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}

function openImportTools() {
  if (get("prompt-dialog").open) return;
  get("prompt-text").value = currentImportPrompt();
  get("prompt-dialog").showModal();
  get("import-copy-status").textContent = "";
}

async function copyImportPrompt() {
  const text = get("prompt-text");
  text.value = currentImportPrompt();
  try {
    await navigator.clipboard.writeText(text.value);
    get("import-copy-status").textContent = "已复制。把提示词和资料一起发给能读取附件的 AI。";
  } catch {
    text.closest("details").open = true;
    text.focus();
    text.select();
    get("import-copy-status").textContent = "提示词已选中，可按系统快捷键复制。";
  }
}

function downloadImportExample() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(readingExample,null,2)],{type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "句读导入示例-日语阅读.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
