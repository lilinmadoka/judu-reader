"use strict";

let currentPage = null, readerArticleId = sampleId, visitingSource = false, savedReadingScroll = 0;
let readingScrollTimer = 0, ignoreReadingScrollUntil = 0, readingScrollTop = 0, savedPin, resumeHighlightTimer = 0;
const pageIds = {home:"home",read:"workspace",library:"library",vocabulary:"vocabulary",records:"records"};
function suspendReadingTracking() {
  clearTimeout(readingScrollTimer);
  readingScrollTimer = 0;
  ignoreReadingScrollUntil = performance.now()+240;
  readingActivity.interrupt(true);
}
function visibleReadingLine() {
  if (bookCamera.active()) {
    const node = bookCamera.line();
    return node ? {pane:get("reader"),node,top:node.getBoundingClientRect().top} : null;
  }
  return captureLine(get("reader"),get("passage").querySelectorAll(".paragraph .word"));
}
function refreshReadingBookmark() {
  savedPin?.removeAttribute("data-saved");
  const position = books.position(material.id);
  const resolved = position && resolveReadingPosition(position);
  const word = resolved && bySentencePosition.get(resolved.sentence.id + ":" + resolved.word);
  savedPin = word?.closest(".paragraph")?.querySelector("[data-bookmark]") || null;
  if (savedPin) savedPin.dataset.saved = "";
}
function resolveReadingPosition(position) {
  const exact = bySentence.get(position.sentence);
  const match = exact?.display === position.text && readingOrder.has(exact.id) ? exact :
    material.sentences.map(({id}) => bySentence.get(id)).find((sentence) => sentence.display === position.text);
  const sentence = match || byParagraph.get(position.paragraph)?.[0];
  return sentence && {sentence,word:match ? Math.min(position.word,match.words.length-1) : 0};
}
function rememberReadingWord(node, explicit = false) {
  const token = node && byWord.get(node.dataset.token);
  if (!token || !readingOrder.has(token.sentence)) return;
  if (!explicit && (visitingSource || material.id !== readerArticleId)) return;
  learningState.refreshPositions();
  const old = books.position(material.id);
  const previous = old && resolveReadingPosition(old);
  const sentence = bySentence.get(token.sentence);
  if (!explicit && previous) {
    const difference = readingOrder.get(token.sentence) - readingOrder.get(previous.sentence.id);
    if (difference < 0 || (difference === 0 && token.index <= previous.word)) return;
  }
  if (explicit) {
    suspendReadingTracking();
    readerArticleId = material.id;
    visitingSource = false;
    if (!books.contains(material.id)) books.activate(defaultBookId,material.id);
    savedReadingScroll = get("reader").scrollTop;
  }
  const position = {
    sentence:sentence.id,text:sentence.display,word:token.index,paragraph:sentence.paragraph,
    label:sentence.paragraphLabel || "",updatedAt:Math.max(Date.now(),(old?.updatedAt || 0)+1),
  };
  if (books.active() === defaultBookId) readingPositions.set(material.id,position);
  else books.remember(material.id,position);
  startCurrentPassage(false);
  saveReading();
  refreshReadingBookmark();
  if (explicit) flash("已记为续读位置");
}
function flushReadingPosition(saveFirst = false) {
  const pending = Boolean(readingScrollTimer);
  clearTimeout(readingScrollTimer);
  readingScrollTimer = 0;
  if (currentPage !== "read" || visitingSource || !material || articleReview.active()) return;
  if (pending || (saveFirst && startedPassages.has(material.id) && !books.position(material.id))) {
    rememberReadingWord(visibleReadingLine()?.node);
  }
}
function queueReadingPosition() {
  clearTimeout(readingScrollTimer);
  readingScrollTimer = 0;
  const top = get("reader").scrollTop;
  const forward = top > readingScrollTop;
  readingScrollTop = top;
  if (!forward || currentPage !== "read" || visitingSource || articleReview.active() ||
      dividerDrag || performance.now() < ignoreReadingScrollUntil) return;
  readingScrollTimer = setTimeout(flushReadingPosition,180);
}
function resumeReadingPosition() {
  const position = books.position(material.id);
  const point = position && resolveReadingPosition(position);
  const word = point && bySentencePosition.get(point.sentence.id+":"+point.word);
  if (!word) return false;
  suspendReadingTracking();
  const reader = get("reader");
  if (bookCamera.active()) bookCamera.focus(word,false);
  else reader.scrollTop += word.getBoundingClientRect().top-reader.getBoundingClientRect().top-Math.min(120,reader.clientHeight*.24);
  closePeek();
  clearTimeout(resumeHighlightTimer);
  reader.querySelector(".resume-target")?.classList.remove("resume-target");
  word.classList.add("resume-target");
  resumeHighlightTimer = setTimeout(() => word.classList.remove("resume-target"),1500);
  return true;
}
function showPage(page) {
  if (currentPage === page) return;
  cancelLookupSignal();
  articleReview.close();
  if (currentPage === "read" && !visitingSource) {
    flushReadingPosition(true);
    savedReadingScroll = get("reader").scrollTop;
  }
  setAppearanceOpen(false);
  currentPage = page;
  document.body.dataset.studyPage = page;
  get("reading-anchor").hidden = get("tape-progress").hidden = page !== "read";
  appearanceToggle.hidden = page !== "read";
  for (const [kind,id] of Object.entries(pageIds)) {
    get(id).hidden = kind !== page;
    if (kind === page) get(kind+"-tab").setAttribute("aria-current","page");
    else get(kind+"-tab").removeAttribute("aria-current");
  }
  closePeek(true,true); selectParagraph(null);
  window.scrollTo(0,0);
  if (page === "library") {
    renderLibrary();
    smoothIn(get("library").querySelector(".library-inner"),{distance:5,duration:175});
  } else if (page === "read") {
    if (folioInput.checked) folios.mount(material.id);
    restoreAside();
    bookCamera.layout();
    refreshTapes();
    readingActivity.observe();
  } else studyHome.render(page);
  markState();
  readerClock.sync();
}
function openStudyLibrary(completedOnly = false) {
  if (completedOnly) resetArchiveFilters({status:"complete"});
  showPage("library");
  books.show("archive");
  renderLibrary();
}
function showPriorityReviewSource(id) {
  if (currentPage !== "read" || !visitingSource) return false;
  return material.id === id || renderMaterial(id);
}
function openMaterial(id,{visit = false,book = null} = {}) {
  articleReview.close();
  if (!getMaterial(id)) return false;
  const wasReading = currentPage === "read";
  const wasVisiting = visitingSource;
  const changed = material.id !== id;
  if (!wasVisiting && wasReading && (changed || visit)) {
    flushReadingPosition(true);
    savedReadingScroll = get("reader").scrollTop;
  } else if (!visit) {
    flushReadingPosition();
  }
  if (!visit) {
    if (book !== null) books.activate(book,id);
    else if (!books.contains(id)) books.activate(defaultBookId,id);
    else if (books.last() !== id) books.activate(books.active(),id);
  }
  if (changed && !renderMaterial(id)) return false;
  visitingSource = visit;
  showPage("read");
  if (visit) return true;
  readingActivity.activity();
  if (readerArticleId !== id) savedReadingScroll = 0;
  readerArticleId = id;
  if (!resumeReadingPosition() && (changed || wasVisiting || !wasReading)) {
    suspendReadingTracking();
    if (bookCamera.active()) bookCamera.first();
    else get("reader").scrollTop = savedReadingScroll;
  }
  refreshReadingBookmark();
  saveReading();
  return true;
}


function articleReviewLabel(summary) {
  return `累计掌握 ${summary.mastered} · 待复习 ${summary.due}` + (summary.newCount ? ` · 新词 ${summary.newCount}` : "");
}

function renderReviewReminders() {
  const now = Date.now();
  const grouped = reviewCatalog.byArticle({ownedOnly:true});
  const summaries = new Map([...grouped].map(([id,cards]) =>
    [id,summarizeReviewCards(reviewCatalog.select(cards,{now}),now)]));
  const legacyOwners = new Map();
  for (const [id,cards] of grouped) {
    for (const {key} of cards) {
      if (hasReviewedCard(key)) legacyOwners.set(key,legacyOwners.has(key) ? null : id);
    }
  }
  const previousArticles = new Set(legacyOwners.values());
  for (const record of reviewMemory.values()) {
    for (const id of record.articles) {
      if (!summaries.has(id)) summaries.set(id,summarizeReviewCards({entries:[],missing:0},now));
      summaries.get(id).mastered++;
      previousArticles.add(id);
    }
  }
  const article = get("article-review-badge");
  const own = summaries.get(material?.id);
  article.hidden = !own;
  if (own) article.textContent = articleReviewLabel(own);
  for (const row of document.querySelectorAll("[data-review-summary]")) {
    const summary = summaries.get(row.dataset.reviewSummary);
    row.hidden = !summary;
    if (summary) row.textContent = articleReviewLabel(summary);
  }
  for (const tag of document.querySelectorAll("[data-article-review-status]")) {
    const id = tag.dataset.articleReviewStatus;
    const status = reviewActivity.get(id)?.full ? "full" :
      reviewActivity.has(id) || previousArticles.has(id) ? "partial" : "none";
    tag.dataset.status = status;
    tag.textContent = {full:"整篇已复习",partial:"复习过",none:"未复习"}[status];
    tag.closest("button")?.setAttribute("data-review-status",status);
  }
  const today = todayReviewCounts();
  get("review-today-count").textContent = `今日已复习 ${today.reviewed} 张 · 通过 ${today.passed} 张`;
}

function registerStudyActivity(event) {
  if (currentPage !== "read" || idleDialog.contains(event.target) || settingsDialog.contains(event.target) ||
      event.target.closest?.(".study-float")) return;
  const studyArea = event.target.closest?.("#workspace,#read-tab,#review-tab,#reading-anchor");
  if (event.type !== "scroll" && get("reader").contains(event.target) &&
      !event.target.closest("[data-bookmark],[data-pick],#go-questions,#book-controls")) readingActivity.activity(event);
  const state = readerClock.activity(event.type !== "scroll" && Boolean(studyArea));
  if (state.phase === "confirm" && event.cancelable && (event.type === "click" || event.type === "keydown")) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

function bindReaderNavigation() {
  for (const event of ["click","keydown"]) document.addEventListener(event,registerStudyActivity,{capture:true});
  document.addEventListener("scroll",registerStudyActivity,{capture:true,passive:true});
  for (const event of ["wheel","touchmove"]) {
    document.addEventListener(event,registerStudyActivity,{capture:true,passive:true});
    get("reader").addEventListener(event,() => {
      if (articleReview.active()) return;
      ignoreReadingScrollUntil = 0;
      startCurrentPassage();
    },{passive:true});
  }
  document.addEventListener("visibilitychange",() => {
    readerClock.sync();
    if (document.hidden) {
      flushReadingPosition(true);
      studyLog.flush();
    } else if (currentPage !== "read" && currentPage !== "library") studyHome.render(currentPage);
    if (!document.hidden && material) {
      learningState.refreshPositions();
      refreshReadingBookmark();
      markState();
    }
  });
  window.addEventListener("pagehide",() => { flushReadingPosition(true); studyLog.flush(); });
  setInterval(()=>readingActivity.tick(),800);
  for (const page of ["home","vocabulary","records"]) get(page+"-tab").onclick = () => showPage(page);
  get("library-tab").onclick = () => openStudyLibrary();
  get("activity-grid-toggle").onclick = () => showPage("records");
  get("read-tab").onclick = () => {
    if (!articleReview.close(true)) openMaterial(readerArticleId);
  };
  get("review-tab").onclick = () => articleReview.open();
  get("inspect-explain-tab").onclick = () => articleReview.pause();
  get("article-review-badge").onclick = () => articleReview.open();

  setInterval(() => { if (!document.hidden && material) renderReviewReminders(); },30000);
  get("book-dictionary").onclick = () => articleReview.pause();
  get("book-recall").onclick = () => articleReview.open();
  bindLibraryBrowser();
}
