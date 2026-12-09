const folioPhrases = [
  ["en", "One step at a time."],
  ["ja", "また明日"],
  ["it", "Ci vediamo."],
  ["zh-CN", "且读一页"],
  ["ar", "أهلًا وسهلًا"],
  ["ko", "괜찮아요."],
  ["th", "สวัสดี"],
  ["vi", "Cảm ơn."],
  ["hi", "नमस्ते"],
  ["tr", "Kolay gelsin."],
  ["fa", "روز بخیر"],
  ["fr", "À bientôt."],
  ["de", "Alles klar."],
  ["es-MX", "Con calma."],
  ["pt-BR", "Tudo bem?"],
  ["uk", "До зустрічі!"],
  ["sw", "Asante sana."],
  ["mi", "Kia ora."],
];

const folioAtlases = ["a","b","c"];
const folioTilesPerAtlas = 9;
const folioInkColors = ["#3f6654","#8f642e","#795075","#3d627e","#97554b"];

function folioSeed(text) {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0),16777619);
  return hash >>> 0;
}

function folioRange(seed) {
  let state = seed || 1;
  return (min,max) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return min + (max-min) * (state >>> 0) / 4294967296;
  };
}

function createFolioWatermarks(materialId,index) {
  // Recreate the same composition on reopen using only the imported section ID and page number.
  const seed = folioSeed(materialId);
  const range = folioRange(folioSeed(materialId + ":" + index));
  const choose = (items) => items[Math.floor(range(0,items.length))];
  const side = range(0,1) < .5 ? -1 : 1;
  const x = (min,max) => 50 + side * range(min,max);
  const upper = range(0,1) < .5;
  const layer = document.createElement("div");
  layer.className = "folio-watermarks";
  layer.setAttribute("aria-hidden","true");

  function place(node,left,top,size,angle,opacity) {
    node.style.left = left.toFixed(2) + "%";
    node.style.top = top.toFixed(2) + "%";
    node.style.setProperty("--imprint-size",(size*.5).toFixed(1) + "px");
    node.style.setProperty("--imprint-angle",angle.toFixed(1) + "deg");
    node.style.opacity = opacity.toFixed(3);
    layer.append(node);
  }

  const motifCount = folioAtlases.length * folioTilesPerAtlas;
  const primary = (seed + index*11) % motifCount;
  const engravings = Array.from({length:folioTilesPerAtlas},(_,i) => motifCount - folioTilesPerAtlas + i);
  const engraving = choose(engravings.filter((motif) => motif !== primary));
  function impression(motif,left,top,width,angle,opacity) {
    const node = document.createElement("span");
    const tile = motif % folioTilesPerAtlas;
    node.className = "folio-imprint";
    node.dataset.atlas = folioAtlases[Math.floor(motif / folioTilesPerAtlas)];
    node.style.setProperty("--motif-x",`${(tile%3)*50}%`);
    node.style.setProperty("--motif-y",`${Math.floor(tile/3)*50}%`);
    place(node,left,top,width,angle,opacity);
  }

  impression(primary,x(14,24),upper ? range(35,43) : range(47,56),range(248,335),range(-15,16),range(.22,.28));
  impression(engraving,x(-30,-18),range(76,84),range(116,165),range(-22,17),range(.17,.26));

  const [language,text] = folioPhrases[(seed + index*5) % folioPhrases.length];
  const node = document.createElement("span");
  node.className = "folio-phrase";
  node.lang = language;
  if (language === "ar" || language === "fa") node.dir = "rtl";
  node.textContent = text;
  node.style.color = choose(folioInkColors);
  place(node,x(-17,-3),upper ? range(56,64) : range(32,41),range(39,55),range(-12,12),range(.17,.22));
  return layer;
}

function createReadingFolios({reader, workspace, passage, heading, questions, source}) {
  // The canvas stays the same size. Fit and zoom only change its on-screen scale.
  const width = 650, height = 790;
  const pages = [];
  let paragraphs = [], flatLayer, active = false;
  let exerciseNodes = [], textPages = 0, articleId;
  let fitLimit = 790, zoom = 1;
  const element = (className, tag = "div") => {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  };

  function scaleToFit() {
    if (!active || !reader.clientWidth) return;
    const fit = Math.min((reader.clientWidth - 28) / width, fitLimit / width);
    const scale = Math.max(.52,Math.min(1.55,fit * zoom));
    reader.style.setProperty("--folio-scale",scale);
    reader.style.setProperty("--folio-display-width",`${width*scale}px`);
  }

  function resize(limit, size) {
    fitLimit = limit;
    zoom = size === "default" ? 1 : Number(size) / 18;
    scaleToFit();
  }

  function makePage(materialId) {
    const index = pages.length;
    const slot = element("folio-slot");
    const sheet = element("reading-folio");
    const surface = element("folio-surface");
    const body = element("folio-body");
    const notes = element("folio-notes");
    const tape = element("tape-layer");
    const footer = element("folio-footer", "footer");
    const number = element("folio-page-number", "span");
    number.textContent = String(index + 1).padStart(2,"0");
    sheet.dataset.folio = String(index + 1);
    tape.setAttribute("aria-hidden","true");
    footer.append(number);
    body.append(tape);
    surface.append(createFolioWatermarks(materialId,index),body,footer);
    sheet.append(surface);
    slot.append(sheet,notes);
    passage.append(slot);
    const page = {slot,sheet,body,notes,number,draw:createTapeLayer(tape),hasParagraph:false};
    pages.push(page);
    return page;
  }

  function fits(page, last) {
    return last.offsetTop + last.offsetHeight <= page.body.clientHeight - 2;
  }

  function cloneContinuation(paragraph) {
    const result = paragraph.cloneNode(false);
    const actions = paragraph.querySelector(".para-actions").cloneNode(true);
    actions.querySelector("[data-translate]")?.remove();
    actions.querySelector("[data-pick]")?.removeAttribute("data-has-note");
    actions.querySelector("[data-bookmark]")?.removeAttribute("data-saved");
    result.append(actions,paragraph.querySelector(".english").cloneNode(false));
    return result;
  }

  function appendParagraph(page, record, nextPage) {
    const {section,english,translation} = record;
    // The existing note belongs to this paragraph even after its source is split.
    translation?.remove();
    page.body.append(section);
    if (!fits(page,section)) {
      const sentences = [...english.querySelectorAll(":scope > .sentence")];
      record.nodes = [...english.childNodes];
      for (const sentence of sentences) {
        if (sentence.previousSibling?.nodeType === Node.TEXT_NODE) sentence.previousSibling.remove();
        sentence.remove();
      }
      let part = section, line = english;
      let count = 0;
      for (const sentence of sentences) {
        const gap = count ? document.createTextNode(" ") : null;
        if (gap) line.append(gap);
        line.append(sentence);
        if (!fits(page,part) && (count || page.hasParagraph)) {
          gap?.remove();
          page = nextPage();
          if (count) part = cloneContinuation(section);
          line = part.querySelector(".english");
          page.body.append(part);
          line.append(sentence);
          count = 0;
        }
        if (!fits(page,part)) page.body.dataset.overflow = "";
        count++;
      }
      if (part !== section) {
        const button = section.querySelector("[data-translate]");
        if (button) part.querySelector(".para-actions").append(button);
      }
    }
    page.hasParagraph = true;
    if (translation) page.notes.append(translation);
    return page;
  }

  function restoreExercises() {
    for (const node of exerciseNodes) questions.append(node);
    questions.after(source);
    for (const page of pages) {
      page.exercises?.remove();
      delete page.exercises;
      if (page.body.dataset.overflow === "exercises") delete page.body.dataset.overflow;
    }
  }

  function layoutExercises() {
    if (!active || !textPages) return;
    const focus = document.activeElement;
    const restoreFocus = focus?.closest(".folio-exercises");
    restoreExercises();
    for (const {slot} of pages.splice(textPages)) slot.remove();
    for (const {slot} of pages) slot.style.removeProperty("--folio-sheet-height");
    let page = pages.at(-1);
    function append(nodes) {
      if (!page.exercises) {
        page.exercises = element("questions folio-exercises", "section");
        page.body.append(page.exercises);
      }
      page.exercises.append(...nodes);
    }
    // Keep the exercise heading with the bank or the first question, and each prompt with its choices.
    const blocks = exerciseNodes.map((node) => [node]);
    const end = [...(blocks.pop() || []),source];
    const lastQuestion = blocks.at(-1);
    if (lastQuestion?.[0].matches(".question")) lastQuestion.push(...end);
    else blocks.push(end);
    if (blocks[0]?.[0].id === "question-start" && blocks.length > 1) blocks[1].unshift(...blocks.shift());
    const roomAfterText = !page.body.hasAttribute("data-overflow");
    if (!roomAfterText) page = makePage(articleId);
    for (const nodes of blocks) {
      append(nodes);
      if (fits(page,page.exercises)) continue;
      if (page.hasParagraph || page.exercises.childElementCount > nodes.length) {
        const previous = page.exercises;
        page = makePage(articleId);
        append(nodes);
        if (!previous.childElementCount) previous.remove();
      }
      if (!fits(page,page.exercises)) page.body.dataset.overflow = "exercises";
    }
    // Pagination stays at the standard size. Trim large unused tails after layout.
    const trimmed = [];
    for (const [index,{number,slot,body}] of pages.entries()) {
      number.setAttribute("aria-label",`第 ${index+1} 页，共 ${pages.length} 页`);
      if (body.hasAttribute("data-overflow")) continue;
      const end = Math.max(0,...[...body.children].filter((node) => !node.classList.contains("tape-layer"))
        .map((node) => node.offsetTop+node.offsetHeight));
      const isLast = index === pages.length-1;
      if (body.clientHeight-end < (isLast ? 100 : 158)) continue;
      const paperHeight = Math.max(isLast ? 380 : 585, height-body.clientHeight+end+34);
      trimmed.push([slot,paperHeight]);
    }
    for (const [slot,paperHeight] of trimmed) slot.style.setProperty("--folio-sheet-height",`${paperHeight}px`);
    if (restoreFocus && focus.isConnected) focus.focus({preventScroll:true});
  }

  function mount(materialId) {
    if (active || !materialId || !reader.clientWidth) return;
    flatLayer = passage.querySelector(":scope > .tape-layer");
    paragraphs = [...passage.querySelectorAll(":scope > .paragraph")].map((section) => ({
      section,english:section.querySelector(".english"),translation:section.querySelector(".paragraph-translation"),
      translateButton:section.querySelector("[data-translate]"),
    }));
    if (!flatLayer || !paragraphs.length) return;
    active = true;
    workspace.setAttribute("data-folios", "");
    flatLayer.hidden = true;
    questions.hidden = true;
    exerciseNodes = [...questions.children].filter((node) => !node.classList.contains("tape-layer"));
    articleId = materialId;
    scaleToFit();
    const nextPage = () => makePage(materialId);
    let page = nextPage();
    page.body.append(heading);
    for (const paragraph of paragraphs) page = appendParagraph(page,paragraph,nextPage);
    textPages = pages.length;
    layoutExercises();
  }

  function unmount() {
    if (!active) return;
    restoreExercises();
    questions.hidden = false;
    passage.before(heading);
    for (const {section,english,nodes,translation,translateButton} of paragraphs) {
      if (nodes) english.replaceChildren(...nodes);
      if (translateButton) section.querySelector(".para-actions").append(translateButton);
      if (translation) section.append(translation);
      passage.append(section);
    }
    for (const {slot} of pages) slot.remove();
    pages.length = 0;
    flatLayer.hidden = false;
    paragraphs = [];
    exerciseNodes = [];
    textPages = 0;
    workspace.removeAttribute("data-folios");
    active = false;
  }

  function draw(targets, changedKey, peeling) {
    const byPage = new Map();
    for (const target of targets) {
      const sheet = target.first?.closest(".reading-folio");
      if (!sheet) continue;
      if (!byPage.has(sheet)) byPage.set(sheet,[]);
      byPage.get(sheet).push(target);
    }
    for (const {sheet,draw:drawPage} of pages) drawPage(byPage.get(sheet) || [],changedKey,peeling);
  }

  return {active:() => active,mount,unmount,resize,draw,layoutExercises};
}
