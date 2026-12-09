"use strict";

const archivePageSize = 4;
const archiveProgress = {complete:"已精读",reading:"精读中",unread:"未精读"};
let archivePage = 0, archivePages = 1, archiveStatus = "";

function archiveCategory(paper) {
  if (paper.id.startsWith("cet4_2099_")) return "示例资料";
  return paper.id.startsWith("cet4_") ? "四级真题" : paper.category || "自选阅读";
}

function archiveYear(paper) {
  return archiveCategory(paper) === "四级真题" ? paper.id.match(/^cet4_(\d{4})_/)?.[1] || "" : "";
}

function selectArchivePapers(papers,{category="",year="",status="",query=""},progressFor) {
  return papers.flatMap((paper)=>{
    if ((category && archiveCategory(paper) !== category) || (year && archiveYear(paper) !== year)) return [];
    const searchable = [paper.title,paper.id,archiveCategory(paper),...Object.values(paper.sections)
      .flatMap((s)=>[s.englishTitle || s.title || "",languageLabel(s.language || "en"),s.language])];
    if (query && !searchable.join(" ").toLowerCase().includes(query)) return [];
    const sections = Object.entries(sectionInfo).flatMap(([type,section])=>{
      const item = paper.sections[type], id = paper.id+":"+type;
      if (!item) return [];
      const progress = progressFor(id);
      return status && status !== progress ? [] : [{id,item,section,progress}];
    });
    return status && !sections.length ? [] : [{id:paper.id,paper,sections}];
  });
}

function setArchiveOptions(select,options,defaultLabel) {
  const value = select.value;
  const items = [["",defaultLabel],...options];
  if (items.length !== select.options.length || items.some(([key,label],i)=>
    select.options[i].value !== key || select.options[i].text !== label)) {
    select.replaceChildren(...items.map(([key,label])=>new Option(label,key)));
    select.value = items.some(([key])=>key===value) ? value : "";
  }
}

function resetArchiveFilters({query="",status=""}={}) {
  get("paper-filter").value = query;
  get("paper-category").value = "";
  get("paper-year").value = "";
  archiveStatus = status;
  archivePage = 0;
}

function renderArchiveCard({paper,sections}) {
  const original = paper.pdf ? '<a class="pdf-link" target="_blank" rel="noopener" href="' +
    esc(paperPdfHref(paper)) + '">整卷 PDF ↗</a>' : '';
  const options = sections.map(({id,item,section,progress})=>{
    const position = readingPositions.get(id);
    const location = position?.label ? position.label + " 段" : position && "第 " + position.paragraph + " 段";
    return '<button type="button" class="archive-section" data-open="' + esc(id) + '" data-progress="'+progress+'">' +
      '<span class="archive-section-label">' + esc(section.label) + '</span>' +
      '<small class="archive-progress" data-progress="'+progress+'"><i aria-hidden="true"></i>'+archiveProgress[progress]+'</small>' +
      (item.sourceOnly ? '<small class="archive-source-only">仅原题</small>' : '') +
      (location ? '<small class="continue-tag">续读 · ' + esc(location) + '</small>' : '') +
      '<small class="article-review-tag" data-article-review-status="' + esc(id) + '"></small>' +
      '<small data-review-summary="' + esc(id) + '" hidden></small></button>';
  }).join("");
  const related = paper.related?.filter((id)=>catalogue.has(id)).map((id)=>
    '<button type="button" class="ghost" data-related="' + esc(id) + '">' + esc(catalogue.get(id).title) + '</button>').join("") || "";
  const customLanguage = !archiveYear(paper) && Object.values(paper.sections)[0]?.language;
  return '<article class="paper-item archive-paper"><header><h2>' + esc(paper.title) + '</h2>' + original + '</header>' +
    (paper.sharedNote ? '<p class="muted">' + esc(paper.sharedNote) + '</p>' : '') +
    (customLanguage ? '<p class="muted">' + esc([languageLabel(customLanguage),archiveCategory(paper)].join(" · ")) + '</p>' : '') +
    (options || related ? '<div class="paper-sections">' + options + related + '</div>' : '') + '</article>';
}

function renderLibrary() {
  const examBook = books.examToc();
  const papers = [...catalogue.values()].filter((paper)=>!examBook || paper.id.startsWith("cet4_"))
    .sort((a,b)=>b.id.slice(0,12).localeCompare(a.id.slice(0,12)) || a.id.localeCompare(b.id));
  const allIds = papers.flatMap((paper)=>Object.keys(paper.sections).map((type)=>paper.id+":"+type));
  const pdfs = papers.filter((paper)=>paper.pdf).length;
  const done = allIds.filter((id)=>passageProgress(id)==="complete").length;
  const reading = allIds.filter((id)=>passageProgress(id)==="reading").length;
  get("library-summary").textContent = (pdfs ? pdfs+" 份原卷 PDF · " : "")+allIds.length+" 篇阅读";
  get("library-progress").innerHTML = '<strong class="progress-count">已精读 '+done+' / '+allIds.length+' 篇</strong>' +
    (reading ? ' <span class="muted">· '+reading+' 篇精读中</span>' : "");

  const categorySelect = get("paper-category"), yearSelect = get("paper-year");
  const categories = [...new Set(papers.map(archiveCategory))].sort((a,b)=>
    Number(b==="四级真题")-Number(a==="四级真题") || a.localeCompare(b,"zh-CN"));
  setArchiveOptions(categorySelect,categories.map((label)=>[label,label]),"全部资料");
  const category = categorySelect.value;
  const years = [...new Set(papers.filter((paper)=>!category || archiveCategory(paper)===category).map(archiveYear).filter(Boolean))].sort().reverse();
  setArchiveOptions(yearSelect,years.map((year)=>[year,year+" 年"]),"所有年份");
  get("paper-year-label").hidden = !years.length;
  for (const button of get("paper-progress-filters").querySelectorAll("[data-archive-status]")) {
    button.setAttribute("aria-pressed",String(button.dataset.archiveStatus===archiveStatus));
  }
  const query = get("paper-filter").value.trim().toLowerCase();
  get("archive-clear").hidden = !(category || yearSelect.value || archiveStatus || query);
  const files = selectArchivePapers(papers,{category,year:yearSelect.value,status:archiveStatus,query},passageProgress);
  archivePages = Math.max(1,Math.ceil(files.length/archivePageSize));
  archivePage = Math.min(archivePage,archivePages-1);
  const start = archivePage*archivePageSize;
  const visible = examBook ? books.directorySlice(files,5) : files.slice(start,start+archivePageSize);
  get("archive-pages").hidden = examBook || !files.length;
  get("archive-range").textContent = "第 "+(start+1)+"–"+(start+visible.length)+" 份 · 共 "+files.length+" 份";
  const pageSelect = get("archive-page");
  if (pageSelect.options.length !== archivePages) {
    pageSelect.replaceChildren(...Array.from({length:archivePages},(_,i)=>new Option("第 "+(i+1)+" 页 / 共 "+archivePages+" 页",String(i))));
  }
  pageSelect.value = String(archivePage);
  get("archive-prev").disabled = archivePage === 0;
  get("archive-next").disabled = archivePage >= archivePages-1;
  pageSelect.disabled = archivePages === 1;
  get("paper-list").innerHTML = visible.map(renderArchiveCard).join("") ||
    '<p class="archive-empty">没有符合当前筛选的资料。可以清除筛选或换一个关键词。</p>';
  books.refresh();
  renderReviewReminders();
}

function bindLibraryBrowser() {
  const deck = get("archive-deck"), list = get("paper-list");
  const filtersChanged = ()=>{
    archivePage = 0;
    books.resetDirectory();
    renderLibrary();
  };
  function flipTo(page) {
    if (books.examToc() || page < 0 || page >= archivePages || page === archivePage) return false;
    const direction = Math.sign(page-archivePage);
    archivePage = page;
    renderLibrary();
    playEffect(list,[{transform:"translateX("+(direction*25)+"px)",opacity:.58},{transform:"none",opacity:1}],{duration:190});
    return true;
  }
  get("paper-filter").oninput = filtersChanged;
  get("paper-category").onchange = () => {get("paper-year").value = "";filtersChanged();};
  get("paper-year").onchange = filtersChanged;
  get("paper-progress-filters").onclick = (event)=>{
    const status = event.target.closest("[data-archive-status]");
    if (!status) return;
    archiveStatus = status.dataset.archiveStatus;
    filtersChanged();
  };
  get("archive-clear").onclick = () => {resetArchiveFilters();filtersChanged();get("paper-filter").focus({preventScroll:true});};
  get("archive-prev").onclick = () => flipTo(archivePage-1);
  get("archive-next").onclick = () => flipTo(archivePage+1);
  get("archive-page").onchange = (event)=>flipTo(Number(event.target.value));

  let gesture, suppressClick = 0, lastWheel = 0, wheelDistance = 0, wheelUsed = false;
  function onArrow(event) {
    if (!["ArrowLeft","ArrowRight"].includes(event.key) || event.target.closest("select,input,textarea")) return;
    if (flipTo(archivePage+(event.key==="ArrowRight" ? 1 : -1))) {
      event.preventDefault();
      if (event.target !== deck) deck.focus({preventScroll:true});
    }
  }
  deck.addEventListener("keydown",onArrow);
  get("archive-pages").addEventListener("keydown",onArrow);
  deck.addEventListener("pointerdown",(event)=>{
    if (event.pointerType!=="touch" && event.pointerType!=="pen") return;
    gesture = {id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  deck.addEventListener("pointercancel",()=>{gesture=null;});
  deck.addEventListener("pointerup",(event)=>{
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX-gesture.x, dy = event.clientY-gesture.y;
    gesture = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy)*1.35) return;
    if (flipTo(archivePage-Math.sign(dx))) suppressClick = performance.now()+320;
  });
  deck.addEventListener("wheel",(event)=>{
    const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    const vertical = event.shiftKey ? 0 : event.deltaY;
    if (!horizontal || Math.abs(horizontal) <= Math.abs(vertical)*1.35 || books.examToc() || archivePages < 2) return;
    event.preventDefault();
    const now = performance.now();
    if (now-lastWheel > 160) {wheelUsed=false;wheelDistance=0;}
    lastWheel = now;
    if (wheelUsed) return;
    wheelDistance += horizontal*(event.deltaMode===1 ? 16 : event.deltaMode===2 ? deck.clientWidth : 1);
    if (Math.abs(wheelDistance) >= 50) {
      flipTo(archivePage+Math.sign(wheelDistance));
      wheelUsed = true;
    }
  },{passive:false});
  list.onclick = (event)=>{
    if (performance.now() < suppressClick) {event.preventDefault();return;}
    const open = event.target.closest("[data-open]");
    if (open) {openMaterial(open.dataset.open,{book:books.listingBook()});return;}
    const related = event.target.closest("[data-related]");
    if (related) {
      resetArchiveFilters({query:catalogue.get(related.dataset.related).title});
      filtersChanged();
    }
  };
}
