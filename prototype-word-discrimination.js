"use strict";

function relationSpelling(word,other) {
  const {changes}=relatedAlignment(word,other);
  const letters=[...word].map((letter,i)=>changes[0].has(i) ? '<mark>'+esc(letter)+'</mark>' : esc(letter));
  return '<b lang="en">'+letters.join("")+'</b>';
}

function relationSection(row) {
  if (row.types.has("personal")) return "你曾记混";
  if (row.independent || row.types.has("usage")) return "独立义项与用法";
  if (row.types.has("form")) return "原形与屈折";
  if (["base","derived","family","origin"].some(type=>row.types.has(type))) return "派生与词族";
  if (row.types.has("contrast")) return "常见易混";
  return "形似候选";
}

function relatedWordsPanel(target,{includeSelf=false,spelling=false}={}) {
  if (!isEnglishLanguage(targetLanguage(target)) || target?.analysisAnchor) return "";
  let rows;
  try { rows=personalizedRelations(target,{includeIgnored:true,spelling}); } catch { return ""; }
  const id=targetLexeme(target), active=rows.filter(row=>!row.ignored), ignored=rows.filter(row=>row.ignored);
  const pin=(item)=> '<button type="button" class="ghost" data-word-learn="'+esc(item.id)+'"'+
    (item.status!=="未加入" ? ' disabled' : '')+'>'+(item.status==="未加入" ? "加入学习" : esc(item.status))+'</button>';
  const list=rows=>'<ul class="related-words-list">'+rows.map(row=>{
    const tags=[...row.types].map(key=>relationLabels[key]).filter(Boolean);
    return '<li><div class="related-word-copy">'+relationSpelling(row.word,id.split("|")[0])+
      '<small>'+esc(row.pos)+' · '+esc(row.zh)+'</small><span class="relation-tags">'+esc(tags.join(" · "))+'</span>'+
      (row.note ? '<p>'+esc(row.note)+'</p>' : '')+'</div><div class="related-word-buttons">'+
      (row.ignored ? '' : pin(row))+'<button type="button" class="plain" data-word-ignore="'+esc(row.id)+
      '" data-ignored="'+row.ignored+'" aria-label="'+(row.ignored ? '重新推荐 ' : '减少推荐 ')+esc(row.word)+'">'+
      (row.ignored ? "恢复" : "少推荐")+'</button></div></li>';
  }).join("")+'</ul>';
  const grouped = (rows) => {
    const groups = new Map();
    for (const row of rows) {
      const title = relationSection(row);
      if (!groups.has(title)) groups.set(title,[]);
      groups.get(title).push(row);
    }
    return [...groups].map(([title,values])=>'<div class="related-category"><h4>'+esc(title)+'</h4>'+
      list(values)+'</div>').join("");
  };
  const own=includeSelf && lexicalEntry(id);
  const ownState=own && vocabularyStatus(own,personalLexemes());
  const pending=!spelling && /^[a-z]{4,19}$/.test(id) && lexicalEntry(id);
  if (!active.length && !ignored.length && !own && !pending) return "";
  return '<section class="explain related-words" data-related-word="'+esc(id)+'" data-related-source="'+
    esc(target.materialId || "")+'" data-related-self="'+Boolean(includeSelf)+'"'+(pending ? ' data-related-pending' : '')+
    (active.length || ignored.length || own ? '' : ' hidden')+' aria-label="关联词推荐">'+
    (own ? '<div class="related-self">'+pin({...own,status:ownState})+'</div>' : '')+
    (active.length ? '<h3>关联词</h3>'+grouped(active.slice(0,4)) : '')+
    (active.length>4 ? '<details data-related-extra><summary>更多关联词</summary>'+grouped(active.slice(4,16))+'</details>' : '')+
    (ignored.length ? '<details data-related-ignored><summary>已减少推荐</summary>'+grouped(ignored.slice(0,16))+'</details>' : '')+'</section>';
}

function hydrateRelatedWords(root) {
  const section=root.querySelector("[data-related-pending]");
  if (!section) return;
  section.removeAttribute("data-related-pending");
  setTimeout(()=>{
    if (!section.isConnected || section.matches(":focus-within") || section.querySelector("details[open]")) return;
    const {relatedWord,relatedSource,relatedSelf}=section.dataset;
    const fragment=document.createElement("template");
    fragment.innerHTML=relatedWordsPanel({text:relatedWord,lexeme:relatedWord,language:"en",materialId:relatedSource},
      {spelling:true,includeSelf:relatedSelf==="true"});
    if (fragment.content.firstElementChild) section.replaceWith(fragment.content);
    else section.remove();
  },0);
}

function bindWordLearningActions() {
  document.addEventListener("click",event=>{
    const button=event.target.closest?.("[data-word-learn],[data-word-ignore],[data-word-remove]");
    if (!button) return;
    const section=button.closest("[data-related-word]");
    if (!section) {
      if (button.dataset.wordRemove && changeWordLearning(button.dataset.wordRemove,button.dataset.source,false)) {
        flash("已从关联词学习计划移除");
        studyHome.render("vocabulary");
      }
      return;
    }
    const {relatedWord,relatedSource,relatedSelf}=section.dataset;
    if (button.dataset.wordLearn) {
      const id=button.dataset.wordLearn;
      const origin=currentPage==="read" && relatedSource===material.id ? "article" : "vocabulary";
      if (!changeWordLearning(id,relatedSource,true,origin)) return;
      flash("已加入学习 · "+lexicalEntry(id).word);
      if (currentPage==="vocabulary" && get("dictionary-search").open) studyHome.render("vocabulary");
      // Update the selected control without rebuilding the surrounding dictionary or losing scroll.
      for (const added of section.querySelectorAll("[data-word-learn]")) {
        if (added.dataset.wordLearn!==id) continue;
        added.disabled=true;
        added.textContent="已加入";
      }
      return;
    }
    setWordIgnore(relatedWord,button.dataset.wordIgnore,button.dataset.ignored!=="true");
    const a=section.querySelector("[data-related-extra]")?.open, b=section.querySelector("[data-related-ignored]")?.open;
    const fragment=document.createElement("template");
    fragment.innerHTML=relatedWordsPanel({text:relatedWord.split("|")[0],lexeme:relatedWord,language:"en",materialId:relatedSource},
      {spelling:true,includeSelf:relatedSelf==="true"});
    const replacement=fragment.content.firstElementChild;
    if (!replacement) { section.remove(); return; }
    for (const [selector,open] of [["[data-related-extra]",a],["[data-related-ignored]",b]]) {
      if (open && replacement.querySelector(selector)) replacement.querySelector(selector).open=true;
    }
    section.replaceWith(replacement);
    (replacement.querySelector("summary") || replacement.querySelector("button"))?.focus({preventScroll:true});
  });
}

function confusionPickerMarkup(target) {
  const rows=personalizedRelations(target).slice(0,6);
  return '<form class="confusion-picker" aria-label="记混了" data-confusion-form>'+
    '<strong>你刚才想成了哪个词？</strong>'+
    (rows.length ? '<div class="lookup-parts">'+rows.map(row=>'<button type="button" class="ghost" data-confusion-word="'+
      esc(row.id)+'">'+esc(row.word) + (row.independent ? ' · '+esc(row.zh) : '')+'</button>').join("")+'</div>' : '')+
    '<label>搜索或补充<input name="other" type="search" maxlength="80" placeholder="输入另一个英文单词"></label>'+
    '<p class="muted" data-confusion-status role="status"></p><div class="inspect-actions">'+
    '<button type="submit" class="primary">确认这个词</button><button type="button" class="plain" data-confusion-cancel>返回释义</button></div></form>';
}

function reviewChoiceButton(label,{attribute,value,shortcut="",style="article-review-option"}={}) {
  const hint=shortcut ? '<kbd aria-hidden="true" data-shortcut="'+shortcut+'"></kbd>' : "";
  return '<button type="button" class="'+style+'" aria-label="'+esc(label)+'" '+attribute+'="'+esc(value)+'">'+
    esc(label)+hint+'</button>';
}

function createDiscriminationUI(panel,{finish,changed,canRespond,canContinue}) {
  let state;
  const current=()=>state.questions[state.index];
  const empty=()=>({correct:0,wrong:0,unsure:0,skipped:0});
  const action=(name,label,shortcut="")=>reviewChoiceButton(label,{attribute:"data-discrimination-action",value:name,
    shortcut,style:name==="skip" ? "plain" : "article-review-option"});

  function render() {
    const entry=current();
    panel.dataset.discriminationPhase=state.phase;
    if (state.phase==="complete") {
      const {correct,wrong,unsure,skipped}=state.result;
      panel.innerHTML='<h2 tabindex="-1">本轮辨析完成</h2><p>正确 '+correct+' · 错误 '+wrong+
        ' · 不确定 '+unsure+' · 跳过 '+skipped+'</p>'+action("return","返回复习入口","keyNext");
    } else if (state.phase==="answer") {
      const {question,choices}=entry;
      const context=question.type==="context";
      const distinguishParts=context && new Set(choices.map(choice=>choice.word)).size>1;
      const prompt=context ? "这个词在句子里是什么意思？" : question.target.zh+" · "+question.target.pos;
      const sentence=context ? '<p class="discrimination-sentence" lang="en">'+
        esc(question.sentence).replace(new RegExp("\\b"+question.target.word+"\\b","i"),word=>"<strong>"+word+"</strong>")+'</p>'+
        '<p class="muted">'+(question.original ? "你读过的原句" : "辨析例句")+' · <b lang="en">'+esc(question.target.word)+'</b></p>' : "";
      panel.innerHTML='<p class="muted">'+(state.kind==="inserted" ? "穿插辨析" : (state.index+1)+" / "+state.questions.length)+'</p>'+
        '<h2 tabindex="-1">'+esc(prompt)+'</h2>'+sentence+'<div class="article-review-options">'+choices.map((row,index)=>
          reviewChoiceButton(distinguishParts ? row.pos+" · "+row.zh : context ? row.zh : row.word,{
            attribute:"data-discrimination-choice",value:index,shortcut:"keyQuick"+(index+1),
          })).join("")+reviewChoiceButton("不确定 / 不记得",{
            attribute:"data-discrimination-choice",value:"unsure",shortcut:"keyQuickForgot",
          })+'</div>'+action("skip","跳过这题");
    } else {
      const {question,choices,picked}=entry, {target,focus}=question;
      const correct=picked===target.id;
      const reference=lexicalEntry(correct || !picked ? focus : picked);
      const note=baseRelations(target.id).get(reference?.id)?.note;
      panel.innerHTML='<h2 tabindex="-1">'+(correct ? "辨析正确" : picked ? "对照一下" : "看一下区别")+'</h2>'+
        (question.type==="context" ? '<p class="discrimination-sentence" lang="en">'+esc(question.sentence)+'</p>' : "")+
        '<ul class="article-review-feedback">'+choices.map(row=>{
          const right=row.id===target.id, chosen=row.id===picked;
          const result=right ? "correct" : chosen ? "miss" : "other";
          const status=right && chosen ? "正确答案 · 你的选择" : right ? "正确答案" : chosen ? "你的选择" : "";
          return '<li data-result="'+result+'">'+relationSpelling(row.word,right ? reference?.word || row.word : target.word)+
            '<div><span>'+esc(row.pos)+' · '+esc(row.zh)+'</span>'+(status ? '<strong>'+status+'</strong>' : "")+'</div>'+
            (row.example ? '<span lang="en" class="article-review-gloss">'+esc(row.example)+'</span>' : "")+'</li>';
        }).join("")+'</ul>'+(note ? '<p class="muted">'+esc(note)+'</p>' : "")+
        action("next",state.kind==="inserted" ? "继续复习" : "下一题","keyNext");
    }
    changed();
    panel.querySelector("h2")?.focus({preventScroll:true});
  }

  function recordChoice(picked) {
    const entry=current();
    entry.picked=picked;
    state.result[picked===entry.question.target.id ? "correct" : picked ? "wrong" : "unsure"]++;
    state.phase="feedback";
  }

  function answer(choice) {
    if (state.phase!=="answer") return;
    const {question,choices,eventId}=current(), {target,materialId,focus}=question;
    const picked=choice==="unsure" ? null : choices[Number(choice)];
    if (choice!=="unsure" && !picked) return;
    const correct=picked?.id===target.id;
    const other=correct || !picked ? focus : picked.id;
    const personal=personalLexemes(), prior=discriminationPairs(discriminationAttempts);
    const confirmed=Boolean(prior.get(discriminationTaskKey(target.id,other))?.wrong ||
      (personal.get(target.id)?.reviewed && personal.get(other)?.reviewed));
    saveDiscrimination(target.id,other,correct ? "correct" : picked ? "wrong" : "unsure",
      {confirmed,source:materialId,eventId});
    recordChoice(picked?.id || "");
    render();
  }

  function close() {
    const {kind,result}=state;
    clear();
    finish(kind,result);
  }

  function advance() {
    if (!canContinue(state.kind)) { close(); return; }
    state.index++;
    if (state.index===state.questions.length) {
      if (state.kind!=="standalone") { close(); return; }
      state.phase="complete";
    } else state.phase="answer";
    render();
  }

  function clear() {
    state=undefined;
    panel.hidden=true;
    panel.replaceChildren();
    delete panel.dataset.discriminationPhase;
  }

  function validSnapshot(value) {
    const option=row=>row && lexicalId(row.id) && typeof row.word==="string" &&
      typeof row.zh==="string" && typeof row.pos==="string";
    return value && ["inserted","only","standalone"].includes(value.kind) &&
      ["answer","feedback","complete"].includes(value.phase) && Array.isArray(value.questions) &&
      value.questions.length>=1 && value.questions.length<=12 && Number.isInteger(value.index) && value.index>=0 &&
      (value.phase==="complete" ? value.kind==="standalone" && value.index===value.questions.length :
        value.index<value.questions.length) &&
      Object.keys(empty()).every(key=>Number.isSafeInteger(value.result?.[key]) && value.result[key]>=0 &&
        value.result[key]<=value.questions.length) &&
      value.questions.every(entry=>{
        const q=entry?.question;
        return q && ["reverse","context"].includes(q.type) && option(q.target) && lexicalId(q.focus) &&
          q.focus!==q.target.id && (q.type==="context" ? typeof q.sentence==="string" : reliableDiscriminationPart(q.target.pos)) &&
          Array.isArray(entry.choices) && entry.choices.length>=2 && entry.choices.length<=4 &&
          entry.choices.every(option) && new Set(entry.choices.map(row=>row.id)).size===entry.choices.length &&
          entry.choices.some(row=>row.id===q.target.id) && entry.choices.some(row=>row.id===q.focus) &&
          typeof entry.eventId==="string" && /^[0-9a-z-]{8,72}$/.test(entry.eventId) &&
          (entry.picked===undefined || entry.picked==="" || entry.choices.some(row=>row.id===entry.picked));
      }) && (value.phase!=="feedback" || value.questions[value.index].picked!==undefined);
  }

  panel.addEventListener("click",event=>{
    if (!state || !canRespond()) return;
    const choice=event.target.closest("[data-discrimination-choice]")?.dataset.discriminationChoice;
    if (choice!==undefined) { answer(choice); return; }
    const command=event.target.closest("[data-discrimination-action]")?.dataset.discriminationAction;
    if (command==="skip" && state.phase==="answer") { state.result.skipped++; advance(); }
    if (command==="next" && state.phase==="feedback") advance();
    if (command==="return" && state.phase==="complete") close();
  });
  return {
    clear,
    snapshot:()=>state,
    validSnapshot,
    restore(value) {
      if (!validSnapshot(value)) return false;
      state=value;
      // A saved answer can survive a close between saving the attempt and caching the feedback.
      if (state.phase==="answer") {
        const entry=current(), event=discriminationAttempts.get(entry.eventId);
        if (event && event.target===entry.question.target.id && event.outcome!=="void") {
          recordChoice(event.outcome==="correct" ? event.target : event.outcome==="wrong" ? event.other : "");
        }
      }
      panel.hidden=false;
      render();
      return true;
    },
    start(questions,{kind="standalone"}={}) {
      if (!questions.length) return false;
      state={questions:questions.map(question=>({question,choices:shuffle([...question.options]),eventId:discriminationEventId()})),
        kind,index:0,phase:"answer",result:empty()};
      panel.hidden=false;
      render();
      return true;
    },
  };
}
