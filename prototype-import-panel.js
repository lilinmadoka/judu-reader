"use strict";

const importOutcomes = {info:"正在导入",success:"导入完成",partial:"已导入一部分",error:"导入失败"};
function importStatus(message,outcome = "success",{title = importOutcomes[outcome],files=[],article=""} = {}) {
  const feedback = get("import-feedback");
  feedback.dataset.outcome = outcome;
  feedback.hidden = false;
  get("import-status-title").textContent = title;
  get("import-status").textContent = message;
  const results = get("import-result-details");
  results.hidden = files.length < 2;
  results.open = !results.hidden && files.some((row)=>!row.ok);
  const list = results.querySelector("ul");
  list.replaceChildren(...files.map(({filename,ok,detail,article})=>{
    const item = document.createElement("li"), name = document.createElement("strong"), reason = document.createElement("span");
    name.textContent = filename;
    reason.textContent = (ok ? "" : "失败 · ") + detail;
    item.dataset.outcome = ok ? "success" : "error";
    item.append(name,reason);
    if (article && getMaterial(article)) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "plain";
      open.textContent = "打开篇章";
      open.setAttribute("aria-label","打开 "+filename+" 中的篇章");
      open.onclick = () => openMaterial(article);
      item.append(open);
    }
    return item;
  }));
  const open = get("import-open-result");
  open.hidden = !article || results.open;
  open.dataset.article = article;
}

function importError(error) {
  return ["QuotaExceededError","AbortError","UnknownError"].includes(error?.name) ?
    "设备无法保存这份资料。请检查可用空间后重新导入。" : error?.message || "暂时无法导入。请重新打开资料库再试。";
}

function importAmounts({added=0,originals=0,supplemented=0,backups=0,unchanged=0}={}) {
  return [added && "新增 "+added+" 篇", originals && "新增 "+originals+" 份原卷",
    supplemented && "补充 "+supplemented+" 篇题目译文",backups && "合并 "+backups+" 份学习备份",
    unchanged && unchanged+" 份资料已在库中"].filter(Boolean).join("，");
}

let importingFiles = false;
async function importFiles(files,{backupOnly=false,pasted=false}={}) {
  if (!files.length || importingFiles) return false;
  importingFiles = true;
  const controls = ["import-button","import-paste-submit","import-backup","import-book-into"].map(get);
  const previousFocus = controls.includes(document.activeElement) ? document.activeElement : null;
  controls.forEach((control)=>control.disabled = true);
  const updateReading = (index,title="正在读取")=>importStatus(
    (files.length>1 ? (index+1)+" / "+files.length+" · " : "") + files[index].name,"info",{title});
  const results = new Array(files.length), backups = [];
  const amounts = {added:0,originals:0,supplemented:0,backups:0,unchanged:0};
  let plan, firstArticle = "", savedPaper, receivedPapers = 0, notes = 0, bookError = false;
  const refresh = ()=>{
    catalogue = paperCatalogue();
    if (!receivedPapers) return;
    resetArchiveFilters({query:receivedPapers === 1 ? savedPaper.title : ""});
    if (!plan.id) books.show("archive");
    renderLibrary();
  };

  try {
    updateReading(0);
    const feedback = get("import-feedback").getBoundingClientRect();
    if (feedback.bottom > innerHeight || feedback.top < 70) {
      get("library-import").scrollIntoView({block:"nearest"});
    }
    for (const [index,file] of files.entries()) {
      const filename = file.name;
      updateReading(index);
      try {
        const raw = await readTransferFile(file,backupOnly ? 8*1024*1024 : libraryFileLimit);
        if (raw?.format === "judu-study-backup") {
          if (file.size > 8*1024*1024) throw new Error("学习备份最多 8 MB。请检查是否选对文件。");
          backups.push({index,filename,raw});
          continue;
        }
        if (backupOnly) throw new Error("这是资料文件。请用上方的「选择文件」，或把它拖入导入区。");
        const single = raw?.format !== "judu-library";
        if (single && file.size > maximumFileSize) throw new Error("单篇或单套文件最多 1 MB。多篇请打包后导入。");
        if (!raw?.format) throw new Error("这份 JSON 缺少句读资料格式。请重新用转换提示词生成，或参考示例文件。");
        const incoming = decodeLibrary(raw);
        const next = await books.planImport(incoming,raw.title || (single ? incoming[0].title : ""),plan);
        if (!next) {
          importStatus("已取消创建书籍。资料稍后可以重新拖入。","info",{title:"已取消导入"});
          return false;
        }
        plan ??= {...next,sections:[]};
        updateReading(index,"正在保存");
        const change = await storeLibrary(incoming,single);
        plan = next;
        receivedPapers += incoming.length;
        savedPaper = incoming[0];
        const {added,originals,supplemented} = change;
        const unchanged = !added && !originals && !supplemented;
        amounts.added += added;
        amounts.originals += originals;
        amounts.supplemented += supplemented;
        amounts.unchanged += Number(unchanged);
        notes += incoming.reduce((sum,paper)=>sum+paper.verificationNotes.length,0);
        const paper = incoming.find((item)=>Object.keys(item.sections).length);
        const article = paper ? paper.id+":"+Object.keys(paper.sections)[0] : "";
        firstArticle ||= article;
        results[index] = {filename,ok:true,detail:importAmounts(change) || "资料已在库中",article};
      } catch (error) {
        results[index] = {filename,ok:false,detail:importError(error)};
      }
    }

    if (receivedPapers) {
      catalogue = paperCatalogue();
      bookError = !books.completeImport(plan);
      if (bookError) books.show("archive");
      refresh();
      if (amounts.added || amounts.originals || amounts.supplemented) {
        void navigator.storage?.persist?.().catch(()=>{});
      }
    }
    for (const {index,filename,raw} of backups) {
      updateReading(index,"正在恢复学习记录");
      try {
        restoreReadingBackup(raw);
        amounts.backups++;
        results[index] = {filename,ok:true,detail:"已合并学习记录"};
      } catch (error) {
        results[index] = {filename,ok:false,detail:importError(error)};
      }
    }
    const completed = results.filter((row)=>row?.ok).length;
    const failed = results.length-completed;
    let summary = importAmounts(amounts);
    if (receivedPapers && plan.id && plan.sections.length && !bookError) summary += "。已加入《"+plan.title+"》";
    if (failed) summary += (summary ? "。":"") + (files.length === 1 ?
      files[0].name+" · "+results[0].detail : failed+" 份文件未导入，展开可查看原因。");
    if (bookError) summary += "。资料已存入全部资料，书籍目录暂时没有保存成功。";
    if (notes && completed) summary += "。有 "+notes+" 条待核对项，可在篇章里查看。";
    importStatus(summary || "资料已导入。",completed ? (failed || bookError ? "partial" : "success") : "error",{
      title:!failed && !bookError && amounts.unchanged===files.length ? "资料已在库中" :
        !failed && !bookError && amounts.backups===files.length ? "备份已导入" : undefined,
      files:results,article:firstArticle && getMaterial(firstArticle) ? firstArticle : "",
    });
    if (pasted && completed && !failed) {
      get("import-paste-text").value = "";
      get("import-paste-panel").hidden = true;
      get("import-paste-toggle").setAttribute("aria-expanded","false");
    }
    return completed > 0;
  } catch (error) {
    importStatus(importError(error),"error");
    return false;
  } finally {
    importingFiles = false;
    controls.forEach((control)=>control.disabled = false);
    if (previousFocus && currentPage === "library" && document.activeElement === document.body) {
      const focus = pasted && get("import-paste-panel").hidden ? get("import-paste-toggle") : previousFocus;
      focus.focus({preventScroll:true});
    }
  }
}

function bindStudyTransfer() {
  const upload = get("paper-upload"), backupUpload = get("backup-upload");
  const paste = get("import-paste-panel"), pasteToggle = get("import-paste-toggle");
  const dropArea = get("import-dropzone"), dragHint = get("import-drag-hint");
  get("import-button").onclick = () => upload.click();
  get("import-help-toggle").onclick = openImportTools;
  get("import-format").onchange = () => { get("prompt-text").value = currentImportPrompt(); };
  get("copy-import-prompt").onclick = () => void copyImportPrompt();
  get("download-import-example").onclick = downloadImportExample;
  get("export-backup").onclick = downloadBackup;
  get("import-backup").onclick = () => backupUpload.click();
  function selectFiles(input,backupOnly) {
    const files = [...input.files];
    input.value = "";
    void importFiles(files,{backupOnly});
  }
  upload.onchange = () => selectFiles(upload,false);
  backupUpload.onchange = () => selectFiles(backupUpload,true);
  pasteToggle.onclick = () => {
    paste.hidden = !paste.hidden;
    pasteToggle.setAttribute("aria-expanded",String(!paste.hidden));
    if (!paste.hidden) get("import-paste-text").focus();
  };
  paste.onsubmit = (event) => {
    event.preventDefault();
    const text = get("import-paste-text").value.trim();
    if (text) void importFiles([new File([text],"粘贴的资料.json",{type:"application/json"})],{pasted:true});
  };
  get("import-open-result").onclick = (event) => openMaterial(event.currentTarget.dataset.article);
  function hasFiles(event) {
    return event.dataTransfer && (event.dataTransfer.files.length || Array.from(event.dataTransfer.types).includes("Files"));
  }
  function mayDrop() {
    return currentPage === "library" && !importingFiles && !document.querySelector("dialog[open]");
  }
  function showDrag(active) {
    dropArea.toggleAttribute("data-dragging",active);
    dragHint.hidden = !active;
  }
  document.addEventListener("dragover",(event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const active = mayDrop();
    showDrag(active);
    event.dataTransfer.dropEffect = active ? "copy" : "none";
  });
  document.addEventListener("dragleave",(event) => {
    if (!event.relatedTarget && (event.target === document.documentElement ||
        event.clientX <= 0 || event.clientY <= 0 || event.clientX >= innerWidth || event.clientY >= innerHeight)) {
      showDrag(false);
    }
  });
  document.addEventListener("drop",(event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    showDrag(false);
    if (mayDrop()) void importFiles([...event.dataTransfer.files]);
  });
  document.addEventListener("dragend",()=>showDrag(false));
  window.addEventListener("blur",()=>showDrag(false));
}
