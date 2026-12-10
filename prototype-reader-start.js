"use strict";

const studyLog = createStudyLog();
const readingActivity = createReadingActivity(studyLog,get("reader"),()=>currentPage === "read" &&
  !document.hidden && !articleReview.active() && !settingsDialog.open && !idleDialog.open &&
  !["paused","confirm"].includes(studyClock.update(Date.now(),true).phase));
const studyHome = createStudyHome(studyLog);
const studyClock = createStudyClock(() => readerSettings.idleEnabled ? readerSettings.idleMinutes*60_000 : Infinity);
const idleDialog = get("idle-dialog");
const settingsDialog = get("reader-settings");
const reviewCatalog = createReviewCatalog({sources:getMaterial,positions:learningTargets,
  inRange:reviewTargetInRange,meaning:reviewMeaning,
  timing:(key)=>({reviewed:hasReviewedCard(key),at:reviewDueAt(key)}),
  finished:(id)=>finished.has(id)});
const articleReview = createArticleReview();
const readerClock = createStudyClockControls({
  studyClock,idleDialog,isReading:()=>currentPage === "read",idleMinutes:()=>readerSettings.idleMinutes,
  onIdle:()=>closePeek(),onRest:()=>articleReview.close(),onDialogChange:()=>articleReview.syncTimer(),
});
bindReaderNavigation();
bindDictionarySearch();
bindWordLearningActions();
const openVocabularyPractice = (practice) => {
  if (openMaterial(readerArticleId || material.id,{visit:true})) {
    articleReview.open({...practice,visit:true,returnPage:"vocabulary"});
  }
};
get("vocab-discrimination").onclick = () => openVocabularyPractice({special:true});
get("vocab-matching").onclick = () => openVocabularyPractice({matchingOnly:true});
bindStudyTransfer();
let resumeClockAfterSettings = false;
bindReaderSettings({
  onOpen() {
    cancelLookupSignal();
    setAppearanceOpen(false);
    closePeek();
    resumeClockAfterSettings = studyClock.update(Date.now(),!document.hidden).phase === "running";
    if (resumeClockAfterSettings) readerClock.setRunning(false);
    articleReview.syncTimer();
  },
  onClose(savedSettings) {
    if (savedSettings) {
      renderReviewReminders();
      studyHome.render(currentPage);
      articleReview.applySettings();
    }
    if (resumeClockAfterSettings) readerClock.setRunning(true);
    resumeClockAfterSettings = false;
    articleReview.syncTimer();
  },
});
const savedArticle = books.last() || saved.last;
const restoreLastPassage = typeof savedArticle === "string" && !getMaterial(savedArticle);
if (typeof savedArticle === "string" && getMaterial(savedArticle)) readerArticleId = savedArticle;
renderMaterial(readerArticleId);
const view = new URLSearchParams(location.search).get("view");
if (["read","relax","review"].includes(view)) {
  openMaterial(readerArticleId);
  if (view === "relax") get("clock-relax").click();
}
else if (view === "library") openStudyLibrary();
else showPage(view === "records" || view === "vocabulary" ? view : "home");
refreshAnchorButton();
void loadStoredPapers().then(() => {
  catalogue = paperCatalogue();
  if (restoreLastPassage && readerArticleId === sampleId && !visitingSource && getMaterial(savedArticle)) {
    if (currentPage === "read") openMaterial(savedArticle);
    else readerArticleId = savedArticle;
  }
  if (currentPage === "library") renderLibrary();
  else if (currentPage === "read") renderReviewReminders();
  else studyHome.render(currentPage);
  if (view==="review" && currentPage==="read") articleReview.open();
  refreshAnchorButton();
}).catch(() => importStatus("暂时无法读取设备里的资料库。","error"));
