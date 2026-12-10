"use strict";

// Preview opt-in. No source text is sent to the Worker until the reader explicitly enables it.
const lookupSignalEnabled = new URLSearchParams(location.search).get("word-analysis")==="1";
let lookupWorker, lookupPending, lookupGeneration = 0, lookupWorkerUnavailable = false;
const lookupParts = new Map(Object.entries({
  NOUN:"名词", VERB:"动词", ADJ:"形容词", ADV:"副词", AUX:"助动词", ADP:"介词", PRON:"代词",
}));

function cancelLookupSignal() {
  lookupPending = null;
  document.getElementById("lookup-signal")?.remove();
}

function currentLookupOccurrence(target) {
  if (currentPage!=="read" || document.hidden || articleReview.active() || document.querySelector("dialog[open]") ||
      target!==activeLookup || target.materialId!==material.id || !isEnglishLanguage(targetLanguage(target))) return null;
  const sentence = bySentence.get(target.sentence);
  if (!sentence || !analysisVisible(sentence) || !readingOrder.has(sentence.id)) return null;
  return lexiconOccurrence(target,sentence,material);
}

function lookupSignalWorker() {
  if (!lookupWorker) {
    const inline = globalThis.juduPreviewWorkerSource;
    const url = inline ? URL.createObjectURL(new Blob([inline],{type:"text/javascript"})) :
      new URL("./dist/dictionary-preview/lookup-worker.js",document.baseURI);
    lookupWorker = new Worker(url);
    lookupWorker.onmessage = ({data}) => {
      const pending = lookupPending;
      if (!pending || data.id!==pending.id ||
          !lexiconOccurrenceMatches(pending.occurrence,currentLookupOccurrence(pending.target))) return;
      lookupPending = null;
      if (!data.aligned) return;
      const part = lookupParts.get(data.pos);
      const host = document.querySelector("#inspect-content .lookup-heading");
      if (!host || !part) return;
      const note = document.createElement("p");
      note.id = "lookup-signal";
      note.className = "muted lookup-signal";
      note.textContent = "词形参考 · " + data.lemma + " · 可能为" + part;
      host.after(note);
    };
    lookupWorker.onerror = () => {
      lookupWorkerUnavailable = true;
      if (inline) URL.revokeObjectURL(url);
      cancelLookupSignal();
      lookupWorker?.terminate();
      lookupWorker = null;
    };
    if (inline) lookupWorker.addEventListener("message",() => URL.revokeObjectURL(url),{once:true});
  }
  return lookupWorker;
}

function queueLookupSignal(target) {
  if (!lookupSignalEnabled || lookupWorkerUnavailable || !globalThis.Worker) return;
  const occurrence = currentLookupOccurrence(target);
  if (!occurrence || occurrence.source.length>12000) return;
  const id = ++lookupGeneration;
  try {
    lookupPending = {id, target, occurrence};
    lookupSignalWorker().postMessage({id,source:occurrence.source,spans:occurrence.spans});
  } catch {
    lookupWorkerUnavailable = true;
    cancelLookupSignal();
  }
}
