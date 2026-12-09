"use strict";

function studyTitle(id) {
  const data = getMaterial(id);
  if (!data) return {title:"资料未在此设备导入",source:"",data};
  const title = data.englishTitle || (data.key === "reading" ? data.exam : data.info.title);
  const source = [data.exam,data.key === "reading" ? "" : data.info.label].filter((part)=>part && part !== title).join(" · ");
  return {title,source,data};
}

function studyCardKind(target) {
  if (isAnalysisMark(target)) return "excerpt";
  return target.start !== target.end || /\s/.test(target.text.trim()) ? "phrase" : "word";
}

function studyVocabulary() {
  const entries = new Map();
  for (const target of learningTargets()) {
    const type = studyCardKind(target);
    const language = targetLanguage(target);
    const head = type === "word" ? studyWord(target)?.head || norm(target.text) : target.text;
    const key = JSON.stringify([language,type,type === "word" ? head : target.cardKey]);
    if (!entries.has(key)) entries.set(key,{type,head,language,cards:new Map(),materials:new Set(),mastered:false});
    const item = entries.get(key);
    item.cards.set(target.cardKey,target);
    if (!target.standalone) item.materials.add(target.materialId);
    item.mastered ||= Boolean(reviewMemory.get(target.cardKey)?.masteredAt);
  }
  return [...entries.values()].reverse();
}

function actionableStudyCards(now,{ownedOnly=false}={}) {
  const groups = reviewCatalog.byArticle({ownedOnly});
  for (const [id,cards] of groups) {
    const {entries} = reviewCatalog.select(cards,{now});
    if (entries.length) groups.set(id,entries);
    else groups.delete(id);
  }
  return groups;
}

function createStudyHome(log) {
  const home = get("home"), vocab = get("vocabulary"), records = get("records");
  const amount = new Intl.NumberFormat("zh-CN");
  const dateLabel = new Intl.DateTimeFormat("zh-CN",{month:"long",day:"numeric",weekday:"short"});
  const types = [["word","单词"],["phrase","短语"],["excerpt","详解片段"]];
  const scopes = [["all","全部"],["words","阅读"],["sentences","精读"],["reviews","复习"]];
  let vocabularyFilter = "all", calendarScope = "all", pickedDay = reviewDay(), limit = 40, expandedQueue = false;
  let forecast = [], cache, cachedRevision = -1;
  const today = () => reviewDay();
  const filterButton = (attribute,value,label,active) =>
    '<button type="button" class="tab" '+attribute+'="'+value+'" aria-pressed="'+active+'">'+label+'</button>';
  const areaHeader = (title,extra="")=>'<header class="study-section-head"><h2>'+title+'</h2>'+extra+'</header>';
  const activeTotal = (day) => day.words || day.sentences || day.reviews || day.completed;
  const summaryLine = (day) => "阅读 " + amount.format(day.words) + " 词 · 精读 " + amount.format(day.sentences) +
    " 句 · 复习 " + amount.format(day.reviews) + " 张" + (day.completed ? " · 完成精读 " + day.completed + " 篇" : "");
  function summaries() {
    if (cachedRevision !== log.revision()) {
      cache = new Map([...log.days].map(([day,value])=>[day,summarizeStudyDay(value)]));
      cachedRevision = log.revision();
    }
    return cache;
  }
  const daySummary = (day)=>summaries().get(day) || summarizeStudyDay();
  const dateText = (day)=>dateLabel.format(studyDate(day));
  function renderToday(row) {
    let legacy;
    const {marked,learned} = studyVocabularyActivity(log.days.get(today()),(key)=>{
      legacy ??= new Map([...marks.values()].map((target)=>[target.cardKey,studyWord(target)?.key]));
      return legacy.get(key);
    });
    const cards = [["reading","已阅读单词",row.words,"词次"],["mark","已标记单词",marked,"词"],
      ["learn","已学习单词",learned,"词"],["finish","已精读篇章",row.completed,"篇"]];
    const date = get("study-today");
    date.dateTime = today();
    date.textContent = dateText(today());
    get("study-daily-metrics").innerHTML = cards.map(([kind,label,value,unit])=>
      '<div class="study-daily-card" data-daily-kind="'+kind+'"><dt'+(kind === "reading" ?
        ' title="根据前台停留估算，用正文贴纸校准，跳过的词位不计入。"' : '')+'><i aria-hidden="true"></i>'+label+'</dt>'+
      '<dd><strong>'+amount.format(value)+'</strong><span>'+unit+'</span>'+
      (kind === "learn" ? '<small>当天至少复习一次</small>' : '')+'</dd></div>').join("");
    const completed = get("study-daily-completed");
    completed.hidden = !row.completed;
    completed.querySelector("ul").innerHTML = [...row.articles].filter(([,activity])=>activity.completed)
      .map(([id])=>{
        const {title,data,source}=studyTitle(id);
        return '<li>'+(data ? '<button type="button" class="plain" data-study-open="'+esc(id)+'">'+esc(title)+'</button>' :
          '<span>'+esc(title)+'</span>')+(source ? '<small>'+esc(source)+'</small>' : '')+'</li>';
      }).join("");
  }
  function stat(label,value,button) {
    const action = button === "close-read" ? 'data-study-page="library" data-library-completed' :
      button === "words" ? 'data-study-page="records" data-study-scope="words"' : 'data-vocab-filter="'+button+'" data-study-page="vocabulary"';
    return '<button type="button" class="study-stat" '+action+'><strong>'+amount.format(value)+'</strong><span>'+label+'</span></button>';
  }
  function resumeCard() {
    const {title,source,data} = studyTitle(readerArticleId);
    const hasSession = data && (startedPassages.has(readerArticleId) || books.last() === readerArticleId || books.position(readerArticleId));
    if (!hasSession) return '<p class="study-overline">开始阅读</p><h2>从一篇文章开始</h2>' +
      '<button type="button" class="primary" data-study-page="library">打开资料库</button>';
    const savedPosition = books.position(readerArticleId);
    const position = savedPosition && (savedPosition.label ? savedPosition.label+" 段" : "第 "+savedPosition.paragraph+" 段");
    let progress = "";
    if (savedPosition) {
      const lines = data.sentences;
      const exact = lines.find((line)=>line.id === savedPosition.sentence && displaySentence(line) === savedPosition.text) ||
        lines.find((line)=>displaySentence(line) === savedPosition.text);
      const line = exact || lines.find(({paragraph})=>paragraph === savedPosition.paragraph);
      const lengths = lines.map((item)=>tokensFor(displaySentence(item),data.language).length);
      const index = lines.indexOf(line), total = lengths.reduce((sum,n)=>sum+n,0);
      if (index >= 0 && total) {
        const at = lengths.slice(0,index).reduce((sum,n)=>sum+n,0) + Math.min(exact ? savedPosition.word+1 : 1,lengths[index]);
        progress = '<div class="study-resume-track"><progress value="'+at+'" max="'+total+
          '" aria-label="续读位置：第 '+at+' 词，共 '+total+' 词"></progress><small title="续读位置">'+
          amount.format(at)+' / '+amount.format(total)+' 词</small></div>';
      }
    }
    const status = position ? '<p class="study-origin">'+esc(position)+'</p>' :
      '<p class="study-origin">'+esc(progressLabels[passageProgress(readerArticleId)])+'</p>';
    return '<p class="study-overline">继续阅读</p><h2 dir="auto"'+(data.englishTitle ? ' lang="'+esc(data.language)+'"' : '')+'>'+esc(title)+'</h2>'+
      (source ? '<p class="study-source">'+esc(source)+'</p>' : '')+
      '<div class="study-resume-bottom"><button type="button" class="primary" data-study-open="'+esc(readerArticleId)+
      '">继续读 <span aria-hidden="true">→</span></button><div class="study-resume-position">'+status+progress+'</div></div>';
  }

  function reviewQueue(groups) {
    const dueKeys = new Set(), pendingKeys = new Set(), rows = [], newRows = [];
    let next = Infinity;
    for (const cards of groups.values()) for (const {key,state,at} of cards) {
      if (state==="due") dueKeys.add(key);
      if (state==="scheduled") next=Math.min(next,at);
      else pendingKeys.add(key);
    }
    const owned=actionableStudyCards(undefined,{ownedOnly:true});
    for (const [id,cards] of owned) {
      const due = [], fresh = [];
      for (const card of cards) {
        if (card.state === "new") fresh.push(card);
        else if (card.state === "due") due.push(card);
      }
      if (due.length) {
        due.sort((a,b)=>a.at-b.at);
        rows.push({id,due,at:due[0].at});
      }
      if (fresh.length) newRows.push({id,due:fresh,mode:"new"});
    }
    rows.sort((a,b)=>a.at-b.at || b.due.length-a.due.length);
    const dueRow = ({id,due,mode="due"})=>{
      const {title,source}=studyTitle(id);
      const preview = due.map(({target})=>'<li lang="'+esc(targetLanguage(target))+'">'+esc(target.text)+'</li>').join("");
      return '<div class="study-due-row"><details><summary><strong dir="auto">'+esc(title)+'</strong><small>'+
        esc(source || "当前篇章")+' · '+due.length+(mode==="new" ? ' 张待首次复习' : ' 张')+
        '</small></summary><ul class="study-cues">'+preview+'</ul></details>'+
        '<button type="button" class="ghost" data-study-review="'+esc(id)+
        '" aria-label="'+esc("复习 "+title)+'">复习这篇</button></div>';
    };
    const priorityCount = pendingKeys.size;
    const priorityButton = priorityCount ? '<button type="button" class="primary study-priority-review" data-study-priority>' +
      '全局优先复习 · '+priorityCount+' 张</button>' : '';
    if (!rows.length) return areaHeader("建议复习")+priorityButton+'<p class="study-review-empty">'+
      (dueKeys.size ? "到期的关联词可以从全局入口复习。" : "现在没有到期卡片")+'</p>'+
      (Number.isFinite(next) ? '<p class="muted">下一张 · '+esc(new Date(next).toLocaleString("zh-CN",{
        month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}))+'</p>' : "")+
      (newRows.length ? dueRow(newRows.at(-1)) : '<p class="muted">在文章里贴下想记的词，阅读后可以在这里找到复习入口。</p>');
    const shown = expandedQueue ? rows : rows.slice(0,3);
    return areaHeader("建议复习",'<span class="study-due-total">'+dueKeys.size+' 张到期 · '+rows.length+' 篇</span>')+
      priorityButton+'<div class="study-due-list">'+shown.map(dueRow).join("")+'</div>'+(rows.length>3 ? '<button type="button" class="plain" id="study-queue-more">'+
        (expandedQueue ? "收起" : "查看全部")+'</button>' : "");
  }

  function calendarMarkup() {
    const now = studyDate(today());
    const first = new Date(now);
    first.setDate(first.getDate()-364);
    const offset = (first.getDay()+6)%7;
    const months = [], days = Array(offset).fill('<span class="study-empty-day" aria-hidden="true"></span>');
    const date = new Date(first);
    let month = 0, lastColumn = -8;
    for (let index=0;index<365;index++) {
      const day = reviewDay(date), column = Math.floor((index+offset)/7)+1;
      if (month !== date.getMonth()+1 && column-lastColumn >= 3) {
        month = date.getMonth()+1;
        lastColumn = column;
        months.push('<span style="grid-column:'+column+'">'+month+'月</span>');
      }
      const row = daySummary(day), label = dateText(day) + " · " + (activeTotal(row) ? summaryLine(row) : "无活动记录");
      days.push('<button type="button" class="study-day" data-study-day="'+day+'" data-level="'+studyActivityLevel(row,calendarScope)+
        '" tabindex="'+(day === pickedDay ? "0" : "-1")+'" aria-pressed="'+(day === pickedDay)+'"'+
        (day === today() ? ' aria-current="date"' : '')+' title="'+esc(label)+'" aria-label="'+esc(label)+'"></button>');
      date.setDate(date.getDate()+1);
    }
    return areaHeader("贡献热力图",'<div class="study-calendar-range"><span>近一年</span>'+
      '<button type="button" class="plain study-back-today" data-study-today'+(pickedDay===today() ? ' hidden' : '')+'>回到今天</button></div>')+
      '<div class="study-calendar-toolbar"><div class="study-filters" aria-label="活动类型">'+scopes.map(([id,label])=>
        filterButton("data-study-scope",id,label,id===calendarScope)).join("")+'</div>'+
      '<p class="study-legend" aria-label="颜色由浅至深表示活动量增加">少 '+
      [0,1,2,3,4].map((level)=>'<i data-level="'+level+'"></i>').join("")+' 多</p></div>'+
      '<div class="study-calendar-scroll"><div class="study-calendar" style="--weeks:'+Math.ceil(days.length/7)+'">'+
      '<div class="study-months" aria-hidden="true">'+months.join("")+'</div><div class="study-weekdays" aria-hidden="true">'+
      '<span>一</span><span>三</span><span>五</span><span>日</span></div>'+
      '<div class="study-grid" role="group" aria-label="近一年学习日期">'+days.join("")+'</div></div></div>'+
      '<div class="study-day-detail"></div>';
  }
  function renderCalendar(root) {
    const panel = root.querySelector(".study-calendar-panel");
    const restoreFocus = panel.contains(document.activeElement) && document.activeElement.matches("[data-study-day]");
    panel.innerHTML = calendarMarkup();
    renderDay(panel);
    const scroller = panel.querySelector(".study-calendar-scroll");
    const selected = panel.querySelector('[data-study-day][aria-pressed="true"]');
    if (selected) {
      scroller.scrollLeft = selected.getBoundingClientRect().left-scroller.getBoundingClientRect().left-scroller.clientWidth/2;
      if (restoreFocus) selected.focus({preventScroll:true});
    }
  }
  function renderDay(panel) {
    const value = daySummary(pickedDay), label = dateText(pickedDay);
    const items = [...value.articles].sort(([,a],[,b])=>b.words-a.words || b.sentences-a.sentences || b.reviews-a.reviews);
    const articles = items.map(([id,row])=>({id,row,...studyTitle(id)}));
    const titles = new Map();
    for (const {title} of articles) titles.set(title,(titles.get(title)||0)+1);
    const articleLink = ({id,row,title,source,data})=>{
      const detail = [source,summaryLine(row)].filter(Boolean).join(" · ");
      const caption = titles.get(title)>1 && data?.exam && data.exam!==title ? title+" · "+data.exam : title;
      return '<li>'+(data ? '<button class="plain" type="button" data-study-open="'+esc(id)+'" title="'+esc(detail)+
        '" aria-label="'+esc(title+' · '+detail)+'"><span>'+esc(caption)+'</span><span aria-hidden="true">↗</span></button>' :
        '<span title="'+esc(detail)+'">'+esc(caption)+'</span>')+'</li>';
    };
    panel.querySelector(".study-day-detail").innerHTML = '<p class="study-date-summary" aria-live="polite"><strong>'+
      esc(label)+'</strong><span>'+esc(activeTotal(value) ? summaryLine(value) : "当天无活动记录")+'</span></p>'+
      (articles.length ? '<ul class="study-day-links" aria-label="当天的篇章">'+articles.slice(0,2).map(articleLink).join("")+'</ul>' : "")+
      (articles.length > 2 ? '<details class="study-day-articles"><summary>其余 '+(articles.length-2)+' 篇</summary><ul class="study-day-links">'+
        articles.slice(2).map(articleLink).join("")+'</ul></details>' : "");
    panel.querySelector("[data-study-today]").hidden = pickedDay === today();
  }

  function forecastMarkup(groups, detailed=false) {
    const all = new Map();
    for (const cards of groups.values()) for (const entry of cards) all.set(entry.key,entry);
    const cards = [...all.keys()].map((key)=>reviewMemory.get(key)?.card)
      .filter((card)=>card?.state > 0 && card.stability > 0);
    if (!cards.length) {
      forecast = [];
      return areaHeader("记忆趋势")+'<p class="study-review-empty">复习后生成记忆曲线</p>'+
        '<p class="muted">有排程记录的词汇、短语和详解片段会纳入估算。</p>';
    }
    const now = new Date();
    forecast = Array.from({length:8},(_,index)=>{
      const at = new Date(now);
      at.setDate(now.getDate()+index);
      return cards.reduce((sum,card)=>sum+recallScheduler.get_retrievability(card,at,false),0)/cards.length;
    });
    const percent = (n)=>Math.round(n*100)+"%";
    const counts = new Array(8).fill(0);
    for (const {state,at} of all.values()) {
      if (state === "new") continue;
      const day = counts.findIndex((_,i)=>{
        const end = new Date(now);
        end.setHours(24,0,0,0);
        end.setDate(end.getDate()+i);
        return at < +end;
      });
      if (day >= 0) counts[day]++;
    }
    const chartText = "今天预计回想率 "+percent(forecast[0])+"，未来七天未复习预计 "+percent(forecast[7]);
    const schedule = detailed && '<div class="study-due-days"><h3>今天和未来 7 天到期</h3><ol>'+counts.map((count,i)=>
      '<li><span>'+(i ? i+" 天后" : "今天")+'</span><strong>'+count+' 张</strong></li>').join("")+'</ol></div>';
    return areaHeader("记忆趋势",detailed ? "" : '<button type="button" class="plain" data-study-page="records">详情 →</button>')+
      '<div class="study-retention"><strong>'+percent(forecast[0])+'</strong><span>今天预计回想率</span></div>'+
      '<canvas class="study-curve" role="img" aria-label="'+esc(chartText)+'"></canvas>'+
      '<div class="study-curve-labels"><span>今天</span><span>7 天后 · '+percent(forecast[7])+'</span></div>'+
      '<p class="muted">基于 '+cards.length+' 张已有排程的卡片，按未来七天暂未复习估算。</p>'+(schedule || "");
  }

  function drawCurve(root) {
    const canvas = root.querySelector(".study-curve");
    if (!canvas || !forecast.length) return;
    const {width,height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(2,window.devicePixelRatio || 1);
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale,scale);
    const bottom = Math.max(0,Math.floor(Math.min(...forecast)*10-.001)/10);
    const top = Math.min(1,Math.ceil(Math.max(...forecast)*10+.001)/10);
    const start = 34, end = width-6;
    const x = (i)=>start+i*(end-start)/7, y = (r)=>7+(height-14)*(top-r)/(top-bottom);
    ctx.strokeStyle = "#e2e7f4";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#586781";
    ctx.font = "10px system-ui";
    ctx.textBaseline = "middle";
    for (const rate of [bottom,(top+bottom)/2,top]) {
      ctx.beginPath();
      ctx.moveTo(start,y(rate));
      ctx.lineTo(end,y(rate));
      ctx.stroke();
      ctx.fillText(Math.round(rate*100)+"%",0,y(rate));
    }
    const path = () => forecast.forEach((rate,i)=>i ? ctx.lineTo(x(i),y(rate)) : ctx.moveTo(x(i),y(rate)));
    ctx.beginPath();
    path();
    ctx.lineTo(end,height-5);
    ctx.lineTo(start,height-5);
    ctx.closePath();
    const wash = ctx.createLinearGradient(0,0,0,height);
    wash.addColorStop(0,"#7478e85c");
    wash.addColorStop(1,"#8eabef05");
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.beginPath();
    path();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#5659c8";
    ctx.setLineDash([4,3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#4548ab";
    ctx.beginPath();
    ctx.arc(x(0),y(forecast[0]),3,0,Math.PI*2);
    ctx.fill();
  }

  function renderVocabulary() {
    const items = studyVocabulary(), query = norm(get("study-vocab-search").value);
    const visible = items.filter((item)=>(vocabularyFilter === "all" || item.type === vocabularyFilter ||
      (vocabularyFilter === "mastered" && item.type === "word" && item.mastered)) &&
      (!query || norm(item.head).includes(query) || [...item.cards.values()].some(({text})=>norm(text).includes(query))));
    get("study-vocab-filters").innerHTML = [["all","全部"],...types,["mastered","累计掌握"]].map(([key,label])=>
      filterButton("data-vocab-filter",key,label,vocabularyFilter===key)).join("");
    get("study-vocab-count").textContent = visible.length+" 项";
    get("study-vocab-list").innerHTML = visible.slice(0,limit).map((item)=>{
      const badge = types.find(([type])=>type===item.type)[1] + (item.mastered ? " · 已达到掌握" : "");
      const meanings = [...item.cards].map(([key,target])=>{
        const meaning = isAnalysisMark(target) ? "" : reviewMeaning(target)?.zh || "";
        const {title,data} = studyTitle(target.materialId);
        const due = reviewDueAt(key);
        return '<li><span>'+esc(meaning || target.text)+'</span><small>'+esc(due ?
          new Date(due).toLocaleDateString("zh-CN",{month:"numeric",day:"numeric"})+" 到期" : "待首次复习")+'</small>'+
          (target.standalone ? '<button type="button" class="plain" data-word-remove="'+esc(target.lexeme)+'" data-source="'+
            esc(target.materialId)+'">移出关联词计划</button>' : data ?
            '<button type="button" class="plain" data-study-open="'+esc(target.materialId)+'">'+esc(title)+' →</button>' : '')+'</li>';
      }).join("");
      const target=[...item.cards.values()][0];
      return '<details class="study-vocab-item"'+(isEnglishLanguage(item.language) && !target.analysisAnchor ?
        ' data-vocab-related="'+esc(targetLexeme(target))+'" data-vocab-source="'+esc(target.materialId)+'"' : '')+'><summary><strong dir="auto" lang="'+
        esc(item.language)+'">'+esc(item.head)+'</strong><small>'+esc(badge)+(item.materials.size ? ' · '+item.materials.size+' 篇' : ' · 关联学习')+
        '</small></summary><ul>'+meanings+'</ul></details>';
    }).join("") || '<p class="study-review-empty">'+(query ? "没有匹配的条目。" : "这里会收录你在阅读中贴过的词、短语和详解片段。")+'</p>';
    get("study-vocab-more").hidden = visible.length<=limit;
  }

  function render(page) {
    if (page === "vocabulary") { renderVocabulary(); return; }
    if (page !== "home" && page !== "records") return;
    const groups = actionableStudyCards(), row = daySummary(today());
    const root = page === "home" ? home : records;
    if (page === "home") {
      const vocabulary = studyVocabulary();
      const count = (type)=>vocabulary.filter((item)=>item.type===type).length;
      const totalWords = [...summaries().values()].reduce((sum,value)=>sum+value.words,0);
      renderToday(row);
      get("study-resume").innerHTML = resumeCard();
      get("study-recommendation").innerHTML = reviewQueue(groups);
      get("study-totals").innerHTML = stat("累计掌握单词",vocabulary.filter((item)=>item.type==="word"&&item.mastered).length,"mastered")+
        stat("已标记单词",count("word"),"word")+stat("已标记短语",count("phrase"),"phrase")+
        stat("已精读篇章",closeReadPassages.size,"close-read")+stat("累计阅读词次",totalWords,"words");
    }
    renderCalendar(root);
    root.querySelector(".study-memory-panel").innerHTML = forecastMarkup(groups,page==="records");
    requestAnimationFrame(()=>drawCurve(root));
  }
  function selectDay(button,focus) {
    const panel = button.closest(".study-calendar-panel");
    const previous = panel.querySelector('[data-study-day][aria-pressed="true"]');
    if (previous) { previous.setAttribute("aria-pressed","false"); previous.tabIndex = -1; }
    pickedDay = button.dataset.studyDay;
    button.setAttribute("aria-pressed","true");
    button.tabIndex = 0;
    renderDay(panel);
    if (focus) {
      button.focus({preventScroll:true});
      const scroller = panel.querySelector(".study-calendar-scroll");
      const {left,right} = scroller.getBoundingClientRect();
      const cell = button.getBoundingClientRect();
      if (cell.left < left+3) scroller.scrollLeft += cell.left-left-3;
      else if (cell.right > right-3) scroller.scrollLeft += cell.right-right+3;
    }
  }
  for (const root of [home,vocab,records]) {
    root.addEventListener("click",event=>{
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-study-priority")) articleReview.openPriority();
      else if (button.dataset.studyReview) {
        const id = button.dataset.studyReview, visit = id !== readerArticleId;
        if (openMaterial(id,{visit})) articleReview.open({direct:true,visit});
      } else if (button.dataset.studyOpen) openMaterial(button.dataset.studyOpen);
      else if (button.dataset.studyPage) {
        if (button.dataset.vocabFilter) vocabularyFilter = button.dataset.vocabFilter;
        if (button.dataset.studyScope) calendarScope = button.dataset.studyScope;
        if (button.dataset.studyPage === "library") openStudyLibrary(button.hasAttribute("data-library-completed"));
        else showPage(button.dataset.studyPage);
      } else if (button.dataset.studyDay) selectDay(button,false);
      else if (button.hasAttribute("data-study-today")) {
        const cell = root.querySelector('[data-study-day="'+today()+'"]');
        if (cell) selectDay(cell,true);
      } else if (button.dataset.studyScope) {
        calendarScope = button.dataset.studyScope;
        renderCalendar(root);
        root.querySelector('[data-study-scope="'+calendarScope+'"]').focus({preventScroll:true});
      } else if (button.dataset.vocabFilter) {
        vocabularyFilter = button.dataset.vocabFilter;
        limit = 40;
        renderVocabulary();
        get("study-vocab-filters").querySelector('[data-vocab-filter="'+vocabularyFilter+'"]').focus();
      } else if (button.id === "study-queue-more") {
        expandedQueue = !expandedQueue;
        get("study-recommendation").innerHTML = reviewQueue(actionableStudyCards());
        get("study-queue-more")?.focus({preventScroll:true});
      } else if (button.id === "study-vocab-more") {
        limit += 40;
        renderVocabulary();
      }
    });
    root.addEventListener("keydown",event=>{
      if (!event.target.matches("[data-study-day]")) return;
      const offset = {ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      const date = studyDate(event.target.dataset.studyDay);
      date.setDate(date.getDate()+offset);
      const cell = root.querySelector('[data-study-day="'+reviewDay(date)+'"]');
      if (cell) selectDay(cell,true);
    });
  }
  get("study-vocab-list").addEventListener("toggle",event=>{
    const row=event.target;
    if (!row.open || !row.dataset.vocabRelated || row.querySelector("[data-related-word]")) return;
    const id=row.dataset.vocabRelated;
    row.insertAdjacentHTML("beforeend",relatedWordsPanel({text:id.split("|")[0],lexeme:id,language:"en",materialId:row.dataset.vocabSource}));
    hydrateRelatedWords(row);
  },true);
  get("study-vocab-search").addEventListener("input",()=>{limit=40;renderVocabulary();});
  const layout = new ResizeObserver(()=>{
    if (currentPage === "home") drawCurve(home);
    if (currentPage === "records") drawCurve(records);
  });
  layout.observe(home);
  layout.observe(records);
  setInterval(()=>{
    if (document.hidden || currentPage !== "home" || home.contains(document.activeElement) || home.querySelector("details[open]")) return;
    const markup = reviewQueue(actionableStudyCards());
    const panel = get("study-recommendation");
    if (panel.innerHTML !== markup) panel.innerHTML = markup;
  },60000);
  return {render};
}
