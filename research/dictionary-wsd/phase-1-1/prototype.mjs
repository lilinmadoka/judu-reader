import {demo} from "./fixtures.mjs";
import {deduct, lookup, normalized, posLabel} from "./lookup.mjs";

const el = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let variant = params.get("variant")==="index" ? "index" : "learning";
let scene, anchor, current, standalone, returnFocus, worker, generation=0;
let showSignal=false;
const saved=new Set(), muted=new Set(), taped=new Set();
const insights={lookups:[], worker:[], ignored:0, sent:0, runtime:"cold"};
window.dictionaryStudy = insights;
const detail=el("detail"), paper=el("paper-scroll"), modal=el("dictionary");
const scopeAllowed = () => !["question","recall"].includes(scene.permission);
const node = (tag, text="", className="") => {
  const element=document.createElement(tag);
  if(className) element.className=className;
  if(text) element.textContent=text;
  return element;
};
function button(text, action, className="button quiet") {
  const element=node("button",text,className);
  element.type="button";
  element.onclick=action;
  return element;
}
function disclose(title,content,className="disclosure") {
  const element=node("details","",className);
  element.append(node("summary",title),content);
  return element;
}
function announce(text) { el("announcement").textContent=text; }
function list(values, render=node.bind(null,"li")) {
  const element=node("ul");
  element.append(...values.map(value=>render(value)));
  return element;
}
function pronounce(head) {
  const available=globalThis.speechSynthesis;
  const voice=available?.getVoices().find(item=>item.localService && /^en[-_]/i.test(item.lang));
  if(!voice) { announce("没有可用的本机英语语音"); return; }
  const speech=new SpeechSynthesisUtterance(head);
  speech.voice=voice;
  available.cancel();
  available.speak(speech);
}
function renderSense(sense) {
  const li=node("li");
  li.append(node("span",sense.zh));
  if(sense.example) li.append(node("p",sense.example,"example"));
  if(sense.state) {
    const source=node("div");
    source.append(node("p",sense.state==="unmapped" ? "暂无已记录的 OEWN 对齐" : "中文核心义待审核。COW 仅作来源候选。"));
    for(const origin of sense.sources) {
      source.append(node("p",origin.id+" · "+origin.ili+" · "+origin.gloss));
      source.append(node("p",origin.cow ? "COW "+origin.cow.id+" · "+origin.cow.terms.join("、") : "COW 无当前中文映射"));
    }
    li.append(disclose(sense.state==="unmapped" ? "未对齐" : "查看来源",source,"source"));
  }
  return li;
}
function grouped(rows) {
  const box=node("div","","senses");
  for(const [pos,senses] of Map.groupBy(rows,row=>row.pos)) {
    const section=node("section");
    section.dataset.pos=pos;
    section.append(node("h3",posLabel(pos)),list(senses,renderSense));
    box.append(section);
  }
  return box;
}
function entryBox(entry, independent) {
  const root=node("article","","entry");
  root.dataset.head=entry.head;
  const head=node("div","","headline");
  const words=node("div","","form-info");
  const label=node("strong",entry.head);
  label.lang="en";
  words.append(label,node("span",entry.ipa));
  head.append(words,button("发音",()=>pronounce(entry.head)));
  root.append(head);
  if(entry.formType) root.append(node("p",entry.formType,"forms"));
  if(variant==="index" && entry.core.length) {
    const layers=node("div");
    for(const [pos,rows] of Map.groupBy(deduct([...entry.core,...entry.raw]),sense=>sense.pos)) {
      layers.append(disclose(posLabel(pos)+" · "+rows.length,grouped(rows)));
    }
    root.append(layers);
  } else {
    root.append(grouped(entry.core.length?entry.core:entry.raw));
    if(entry.core.length && (entry.raw.length||entry.definitions.length)) {
      const raw=node("div");
      raw.append(list(entry.raw,row=>node("li",posLabel(row.pos)+" · "+row.zh)));
      root.append(disclose("ECDICT 原始细义 · "+entry.raw.length,raw));
    }
  }
  if(entry.definitions.length) root.append(disclose("英文释义",list(entry.definitions.map(row=>row.join ? row.join(" · ") : String(row)))));
  const relations=node("div","","related");
  for(const [name,values] of Object.entries(entry.related)) {
    if(!values.length) continue;
    const row=node("div"), actions=node("section");
    row.append(node("span",name),actions);
    actions.append(...values.map(value=>button(value,event=>openDictionary(value,event.currentTarget))));
    relations.append(row);
  }
  if(relations.childElementCount) root.append(relations);
  if(!independent) {
    const actions=node("div","","actions");
    const index=current.occurrence.key;
    for(const [label,state,key] of [["加入学习",saved,current.cardKey],["少推荐",muted,current.cardKey],["贴纸",taped,index]]) {
      const control=button(label,()=>{
        state.has(key) ? state.delete(key) : state.add(key);
        paintTape();
        renderInspector();
        const refreshed=[...detail.querySelectorAll(".actions button")].find(item=>item.textContent===label);
        refreshed?.focus({preventScroll:true});
        announce(state.has(key) ? label+" · 已设置（仅本次预览）" : label+" · 已撤销");
      },"");
      control.setAttribute("aria-pressed",String(state.has(key)));
      actions.append(control);
    }
    root.append(actions);
  }
  return root;
}
function showGrammar(element, grammar) {
  element.textContent=grammar?.aligned ? "Wink 候选 · "+grammar.lemma+" · 可能为"+posLabel(grammar.pos)
    : grammar ? "词位信号不可用，继续显示常用义" : "正在检查词位…";
}
function renderResult(root,result,independent) {
  root.replaceChildren();
  const explanations={protected:"此阶段暂停查义。", "unsupported-language":"当前资料不是英语，英语预处理已跳过。",
    missing:"本地词表暂无该词。可以换一个英文词形继续查找。"};
  if(result.state!=="available") {
    root.append(node("p",explanations[result.state],"empty"));
    return;
  }
  root.append(node("p",independent ? "常用词义" : "常用词义 · 学习义整理待复核","entry-note"));
  if(!independent && showSignal) {
    const grammar=node("p","","gram");
    grammar.dataset.signal="";
    showGrammar(grammar,result.grammar);
    root.append(grammar);
  }
  if(!independent) for(const recommendation of result.recommended) {
    root.append(node("p",recommendation.gloss+" · "+recommendation.source,"gram verified-demo"));
  }
  const sections=result.entries.map(entry=>entryBox(entry,independent));
  root.append(...sections);
}
function renderInspector() {
  if(current) renderResult(detail,current,false);
  else detail.replaceChildren(node("p","点击原文中的英文单词","empty"));
}

function peekBody() {
  const wrapper=node("div","","peek-body");
  const copy=node("div");
  copy.append(node("strong",current.surface));
  const meanings=node("div","","peek-senses");
  current.quick.forEach((row,i)=>{
    if(i) meanings.append(document.createTextNode("　"));
    const hint=normalized(row.head)!==normalized(current.surface) ? row.head+" " : "";
    meanings.append(node("em",hint+posLabel(row.pos)+" "),document.createTextNode(row.zh));
  });
  if(!meanings.childElementCount) meanings.textContent="本地词表暂无收录";
  copy.append(meanings);
  wrapper.append(copy,button("详解",()=>{
    el("inspector").focus({preventScroll:true});
    if(window.innerWidth<=760) el("inspector").scrollIntoView({block:"nearest"});
  }));
  return wrapper;
}
function placePeek() {
  const peek=el("peek"), dock=el("peek-dock");
  peek.hidden=true;
  dock.classList.remove("active");
  dock.replaceChildren(node("span","点击英文单词查词，双击预览贴纸"));
  if(!anchor||!current||!["available","missing"].includes(current.state)||modal.open) return;
  const rect=anchor.getBoundingClientRect(), region=paper.getBoundingClientRect();
  if(rect.bottom<=region.top || rect.top>=region.bottom) return;
  peek.replaceChildren(peekBody());
  peek.hidden=false;
  peek.style.left=Math.max(region.left+8,Math.min(rect.left,region.right-peek.offsetWidth-10))+"px";
  peek.style.top=(rect.bottom+7)+"px";
  const bounds=peek.getBoundingClientRect();
  const textRange=document.createRange();
  const collides=[...el("reading").querySelectorAll("p")].some(paragraph=>{
    textRange.selectNodeContents(paragraph);
    return [...textRange.getClientRects()].some(text=>text.width && text.height &&
      text.left<bounds.right && text.right>bounds.left && text.bottom>bounds.top && text.top<bounds.bottom);
  });
  if(bounds.bottom>Math.min(region.bottom,innerHeight-10)||collides) {
    peek.hidden=true;
    dock.replaceChildren(peekBody());
    dock.classList.add("active");
  }
}
const offsetKey = (row, start, end) => [row.id,start,end].join(":");
function paintTape() {
  el("reading").querySelectorAll(".word").forEach(word=>word.classList.toggle("taped",taped.has(word.dataset.key)));
}
function selectWord(word) {
  const started=performance.now();
  const id=++generation;
  anchor=word;
  const span=word.dataset.span.split(":").map(Number);
  current=lookup(word.textContent,{...scene,activeSpans:[span]});
  document.querySelectorAll(".selected").forEach(item=>item.classList.remove("selected"));
  if(scopeAllowed()) word.classList.add("selected");
  renderInspector();
  placePeek();
  const row={id,offset:span[0],state:current.state,signal:showSignal,ms:performance.now()-started,scope:scene.id};
  insights.last={occurrence:current.occurrence?.key||null,cardKey:current.cardKey,
    sourceVisible:!!current.sourceSentence,state:current.state};
  insights.lookups.push(row);
  if(insights.lookups.length>2000) insights.lookups.shift();
  requestAnimationFrame(()=>{row.frameMs=performance.now()-started;});
  if(scopeAllowed() && /^en(?:-|$)/i.test(scene.language) && showSignal) requestWink(id,span);
  announce(current.state==="protected" ? "当前阶段暂停查义" : "已查询 "+word.textContent);
}
function requestWink(id,span) {
  if(params.has("no-worker") || !globalThis.Worker) {applyWink(id,{aligned:false,reason:"unavailable"});return;}
  if(!worker) {
    try {
      const src=window.wsdInlineWorker ? URL.createObjectURL(new Blob([window.wsdInlineWorker],{type:"text/javascript"}))
        : new URL("worker.js",location.href);
      worker=new Worker(src);
      worker.onmessage=event=>applyWink(event.data.id,event.data.result);
      worker.onerror=event=>{
        applyWink(generation,{aligned:false,reason:"unavailable", diagnostic:event.message?.slice(0,200)});
      };
    } catch {
      applyWink(id,{aligned:false,reason:"unavailable"});
      return;
    }
  }
  const row=insights.lookups.find(entry=>entry.id===id);
  row.workerSentAt=performance.now();
  try {
    worker.postMessage({id, source:scene.source, spans:[span],language:scene.language});
    insights.sent++;
  } catch(error) {
    applyWink(id,{aligned:false,reason:"unavailable",diagnostic:error.name});
  }
}
function applyWink(id,result) {
  const row=insights.lookups.find(entry=>entry.id===id);
  const applied=id===generation&&showSignal&&scopeAllowed()&&!!current?.occurrence;
  insights.worker.push({id,applied,lemma:result.lemma,pos:result.pos,aligned:result.aligned,reason:result.reason,diagnostic:result.diagnostic,
    ms:row?.workerSentAt != null ? performance.now()-row.workerSentAt : null});
  if(insights.worker.length>2000) insights.worker.shift();
  if(!applied) {insights.ignored++;return;}
  current={...current,grammar:result};
  insights.runtime=result.aligned?"ready":"fallback";
  const rendered=detail.querySelector("[data-signal]");
  if(rendered) showGrammar(rendered,result);
}
function addParagraph(source,offset,targets) {
  const p=node("p");
  let end=0;
  for(const token of source.matchAll(/[\p{L}\p{M}\p{N}]+(?:[’'‑-][\p{L}\p{M}\p{N}]+)*/gu)) {
    p.append(document.createTextNode(source.slice(end,token.index)));
    end=token.index+token[0].length;
    const startAt=offset+token.index,endAt=offset+end;
    if(!scopeAllowed()) {p.append(document.createTextNode(token[0]));continue;}
    const word=button(token[0],()=>selectWord(word),"word");
    word.lang=scene.language;
    word.dataset.span=startAt+":"+endAt;
    word.dataset.key=offsetKey(scene,startAt,endAt);
    word.classList.toggle("case-target",targets.has(word.dataset.span));
    word.ondblclick=event=>{
      event.preventDefault();
      const key=word.dataset.key;
      taped.has(key)?taped.delete(key):taped.add(key);
      paintTape();
      renderInspector();
    };
    p.append(word);
  }
  p.append(document.createTextNode(source.slice(end)));
  return p;
}
function setScene(id) {
  ++generation;
  scene=demo.find(item=>item.id===id)||demo[0];
  anchor=null; current=null; standalone=null;
  if(modal.open) modal.close();
  el("dictionary-detail").replaceChildren();
  el("case").value=scene.id;
  el("open-dictionary").disabled=!scopeAllowed();
  el("context-toggle").disabled=!scopeAllowed() || !/^en/.test(scene.language);
  el("scope").textContent=({question:"受保护题面",recall:"回想阶段",revealed:"释义已解锁"})[scene.permission]||"原文查词";
  const reading=el("reading");
  reading.classList.toggle("bottom",!!scene.bottom);
  reading.replaceChildren();
  const targets=new Set(scene.spans.map(span=>span.join(":")));
  let offset=0;
  for(const paragraph of scene.source.split("\n")) {
    reading.append(addParagraph(paragraph,offset,targets));
    offset+=paragraph.length+1;
  }
  const message=el("mode-message");
  message.hidden=scopeAllowed();
  message.textContent=scene.permission==="recall" ? "回想完成后才开放查词。" : "完成题目后才开放查词。";
  paper.scrollTop=0;
  renderInspector();
  paintTape();
  placePeek();
}
function openDictionary(value=anchor?.textContent||"", focus=document.activeElement) {
  if(!scopeAllowed()) return;
  if(!modal.open) {
    returnFocus=focus;
    el("peek").hidden=true;
    modal.showModal();
  }
  el("query").value=value;
  if(value) searchDictionary();
  else el("dictionary-detail").replaceChildren();
  el("query").focus();
  el("query").select();
}
function searchDictionary() {
  if(!scopeAllowed()) return;
  const query=el("query").value.trim();
  if(!query) return;
  standalone=lookup(query);
  renderResult(el("dictionary-detail"),standalone,true);
  el("dictionary-detail").scrollTop=0;
}
function stageVariant(next) {
  variant=next;
  const url=new URL(location.href);
  url.searchParams.set("variant",variant);
  try{history.replaceState(null,"",url);}catch{}
  for(const btn of document.querySelectorAll("[data-variant]")) btn.setAttribute("aria-pressed",String(btn.dataset.variant===next));
  renderInspector();
  if(standalone) renderResult(el("dictionary-detail"),standalone,true);
}
for(const row of demo) el("case").add(new Option(row.label,row.id));
el("case").onchange=()=>setScene(el("case").value);
el("open-dictionary").onclick=event=>openDictionary(undefined,event.currentTarget);
el("close-dictionary").onclick=()=>modal.close();
modal.addEventListener("close",()=>{
  if(returnFocus instanceof HTMLElement&&!returnFocus.hasAttribute("disabled")) returnFocus.focus({preventScroll:true});
  placePeek();
});
el("dictionary-form").onsubmit=event=>{event.preventDefault();searchDictionary();};
el("context-toggle").onclick=()=>{
  showSignal=!showSignal;
  el("context-toggle").setAttribute("aria-pressed",String(showSignal));
  if(anchor) selectWord(anchor);
};
window.addEventListener("scroll",placePeek,{passive:true});
paper.addEventListener("scroll",placePeek,{passive:true});
window.addEventListener("resize",placePeek,{passive:true});
for(const btn of document.querySelectorAll("[data-variant]")) btn.onclick=()=>stageVariant(btn.dataset.variant);
document.addEventListener("keydown",event=>{
  if(event.defaultPrevented || modal.open || event.target.closest("input,select,textarea,[contenteditable]")) return;
  if(event.key==="/"&&scopeAllowed()) {event.preventDefault();openDictionary();}
  if(event.key==="Escape") {anchor=null;placePeek();}
  if(event.key==="ArrowLeft"||event.key==="ArrowRight") stageVariant(variant==="learning"?"index":"learning");
});
setScene(params.get("case"));
stageVariant(variant);
