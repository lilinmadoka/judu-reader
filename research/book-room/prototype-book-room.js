"use strict";

function createStudyRoom() {
  const stage=get("book-room"), canvas=get("room-scene"), nav=get("room-reading-actions");
  const shelf=get("room-shelf-books"), details=get("inspector-reading"), drawer=get("room-drawer");
  const sheet=get("room-sheet"), questions=get("questions"), directory=get("room-directory");
  const recall=get("article-review"), reviewTool=get("room-review-tool"), clock=get("study-clock");
  const allReview=get("review"), matching=get("matching"), floatMenu=get("appearance-menu");
  const marginControls=get("room-paragraphs"), paragraphMenu=get("room-paragraph-menu"), chooser=get("room-sentence-chooser");
  const widthInput=get("room-dictionary-width"), widthKey="judu-reader.room-dictionary-width";
  const dictionaryPaging=get("room-dictionary-paging"), dictionaryText=get("room-dictionary-transcript");
  const menus=[get("room-view-menu"),get("room-review-menu"),get("room-tools-menu")];
  const quickActions=get("room-quick-actions"), quickHome=get("room-quick-home"), compactMount=get("room-compact-mount");
  let dictionaryFallback=false, describedPage="", anchorBack=null;
  function placeQuickActions(compact){
    const target=compact?compactMount:quickHome;
    if(quickActions.parentElement===target)return;
    if(quickActions.contains(document.activeElement))get("room-tools-menu").querySelector("summary").focus({preventScroll:true});
    target.append(quickActions);
  }
  function focusReviewMenu(){
    const menu=quickActions.parentElement===compactMount?get("room-tools-menu"):get("room-review-menu");
    menu.querySelector("summary").focus({preventScroll:true});
  }
  function closeMenus(){for(const menu of menus)menu.open=false;}
  widthInput.value=readLocal(widthKey,314);
  const previousNodes=[clock.closest(".study-float"),get("reading-anchor"),get("review-tab"),get("workspace").closest("main")];
  function retainHome(element){
    const home=document.createComment(element.id);
    element.before(home);
    return ()=>home.after(element);
  }
  const restoreDetails=retainHome(details), restoreQuestions=retainHome(questions);
  const restoreReview=retainHome(recall), restoreClock=retainHome(clock);
  const restoreAllReview=retainHome(allReview);
  const restoreMatching=retainHome(matching), restoreMenu=retainHome(floatMenu), restorePeek=retainHome(get("peek"));
  const focusControls=[...nav.querySelectorAll("[data-room-focus]")];
  const modeNames={left:"左页",right:"右页",overview:"全景",turn:"翻页中",shelf:"书架"};
  const cameraLockKey="judu-reader.camera-lock";
  const cameraViewKey="judu-reader.camera-view";
  let locked=readLocal(cameraLockKey,false)===true;
  let scene=null, loading=null, active=false, unavailable=false, currentState=null, displayed=null, shownBook="";
  let pickingSentence=false, noteTimer=0, sheetMode="", directoryPage=0, pendingAnchor="", reviewAnchor="", reviewMode="";
  let cameraSettings=readLocal(cameraViewKey,null), cameraSave=0;
  let paragraphScope=null, positioned=new Map(), currentParaMenu=null, tapeEffect=null, layoutState=null, skipDoubleClick=null;

  function savedPlace() {
    const position=books.position(material.id);
    const found=position&&resolveReadingPosition(position);
    return found?found.sentence.id+":"+found.word:"";
  }
  function original(key){
    return bySentencePosition.get(key);
  }
  function palette(value){
    const colors={green:0,wine:1,navy:2,brown:3};
    return colors[value]??0;
  }
  function bookList(){
    return books.roomEntries().map((book)=>({...book,tone:palette(book.color),available:Boolean(book.resume)}));
  }
  function roomBook(){
    return books.contains(material.id)?books.active():defaultBookId;
  }
  function highlighted(){
    const words=new Map();
    for(const tape of markedInMaterial()){
      const span=wordSpanKey(tape);
      for(let index=tape.start;index<=tape.end;index++){
        words.set(tape.sentence+":"+index,span);
      }
    }
    return words;
  }
  function chapter(){
    const value=Number(get("reading-size").value);
    const font=Number.isFinite(value)&&value>0?Math.round(value*2.43):46;
    const book=roomBook();
    return {
      id:material.id,title:get("paper-title").textContent,book,
      tone:bookList().find((item)=>item.id===book)?.tone||0,font,marked:highlighted(),
      margin:({"620":178,"790":97,"940":72})[get("reading-width").value]||97,
      paper:get("paper-theme").value,candle:get("paper-candle").checked,
      paragraphs:[...byParagraph].map(([number,sentences])=>({
        number,expanded:completed&&passages.has(number),translation:paragraphTranslation(sentences),
        label:sentences[0]?.paragraphLabel||"",
        sentences:sentences.map(({id,display,words})=>({id,text:display,words})),
      })),
    };
  }
  function paragraphTranslation(sentences){
    return sentences?.every((item)=>item.literal||item.zh)?sentences.map((item)=>item.literal||item.zh).join(""):"";
  }
  function texture(name){
    const raw=getComputedStyle(stage).getPropertyValue(name).trim();
    return raw.match(/^url\(["']?([^"']+)["']?\)$/)?.[1]||"";
  }
  function notify(message){
    clearTimeout(noteTimer);
    const box=get("room-notice");
    box.hidden=!message;
    box.textContent=message;
    if(message)noteTimer=setTimeout(()=>{box.hidden=true;},2900);
  }
  function setPick(value,scope=null){
    pickingSentence=value;
    paragraphScope=scope;
    chooser.hidden=true;
    scene?.sentenceMode(value==="sentence",scope);
    scene?.phraseMode(value==="phrase");
    scene?.requestLayout();
    get("room-phrase").setAttribute("aria-pressed",String(value==="phrase"));
    const instructions={sentence:"点原文中的一句，查看意群、结构和直译。",phrase:"从第一个词拖到最后一个词，可查同一句里的词组。"};
    if(value){closePeek(true,true);notify(instructions[value]);}
    else if(!get("room-notice").hidden)notify("");
  }
  function renderShelf(){
    const items=bookList();
    scene?.renderShelf(items);
    shelf.replaceChildren(...items.map((book)=>{
      const button=document.createElement("button");
      button.type="button";
      button.dataset.roomBook=book.id;
      button.textContent=book.title;
      return button;
    }));
  }
  function renderStatus(state){
    currentState=state;
    const isShelf=state.view==="shelf";
    const busy=state.turning||state.busy;
    stage.dataset.roomView=state.view;
    stage.dataset.roomBusy=String(busy);
    get("room-book-title").textContent=isShelf?"书架":bookList().find((item)=>item.id===roomBook())?.title||"句读";
    get("room-state").textContent=isShelf?"选一本书":modeNames[state.view];
    get("room-page-number").textContent=state.count?(state.index+1)+" / "+state.count:"";
    nav.hidden=isShelf;
    marginControls.toggleAttribute("inert",Boolean(state.turning||state.moving));
    marginControls.hidden=isShelf||state.busy||Boolean(sheetMode||reviewMode);
    get("room-appearance").hidden=isShelf;
    get("room-appearance").disabled=busy||state.moving;
    get("room-contents").hidden=isShelf;
    for(const menu of menus)menu.hidden=isShelf;
    if(isShelf){dictionaryPaging.hidden=true;closeMenus();placeQuickActions(false);}
    shelf.hidden=!isShelf;
    get("room-manage").hidden=!isShelf;
    get("room-clock-mount").hidden=isShelf;
    get("room-shelf-toggle").textContent=isShelf?"回书桌":"去书架";
    get("room-shelf-toggle").disabled=busy;
    get("room-prev").disabled=(!state.canBack&&!state.moving&&!state.turning)||state.busy||Boolean(reviewMode);
    const next=get("room-next"), hasNext=state.canNext||state.moving||state.turning;
    const nextLabel=hasNext?"下一页":material.questions.length?"本篇题目":"本篇读完";
    next.disabled=state.busy||Boolean(reviewMode);
    next.textContent=hasNext?"›":nextLabel;
    next.setAttribute("aria-label",nextLabel);
    get("room-questions").hidden=isShelf||!material.questions.length;
    get("room-reading-progress").hidden=isShelf;
    for(const item of focusControls){
      item.disabled=busy||Boolean(reviewMode)||(item.dataset.roomFocus==="right"&&!state.hasRight);
      item.setAttribute("aria-pressed",String(state.view===item.dataset.roomFocus));
    }
    for(const id of ["room-phrase","room-details","room-questions","room-contents","room-match"]){
      get(id).disabled=busy||Boolean(reviewMode);
    }
    updateLock();
    syncMarkButton();
    updateTranscript();
    if(isShelf||busy){closePeek(true,true);closeParagraphMenu();setAppearanceOpen(false);}
    if(state.turning||state.moving)dictionaryPaging.hidden=true;
    dictionaryText.hidden=isShelf;
  }
  function updateTranscript(){
    const transcript=get("room-page-transcript");
    transcript.hidden=Boolean(!currentState||currentState.view==="shelf"||sheetMode||currentState.turning||currentState.busy);
    if(transcript.hidden||!scene)return;
    const paragraphs=[];
    for(const row of scene.readablePage()){
      const block=paragraphs.at(-1);
      if(block?.paragraph===row.paragraph&&block.language===row.language)block.text+=" "+row.text;
      else paragraphs.push(row);
    }
    transcript.replaceChildren(...paragraphs.map(({text,language})=>{
      const p=document.createElement("p");
      p.lang=language;p.textContent=text;
      return p;
    }));
  }
  function updateLock(){
    const button=get("room-lock");
    button.textContent=locked?"解锁视角":"锁定视角";
    button.setAttribute("aria-pressed",String(locked));
    for(const id of ["room-zoom-in","room-zoom-out","room-reset-view"])get(id).disabled=locked;
    stage.toggleAttribute("data-camera-locked",locked);
    const reset=get("room-reset-near");
    reset.hidden=!Object.entries(cameraSettings||{}).some(([key,value])=>Math.abs(value-(key==="zoom"?1:0))>.005);
    reset.disabled=locked;
  }
  function layout({paper,tool,anchor,detailIndex,detailCount,paragraphs,width:w,height:h}){
    layoutState={paper,tool,anchor,detailIndex,detailCount,paragraphs,width:w,height:h};
    if(!w||!h)return;
    positionParagraphs(paragraphs,w,h);
    const compact=w<760||h<510;
    placeQuickActions(compact);
    const nextFallback=compact||tool.left<8||tool.right>w-8||tool.top<48||tool.bottom>h-28||tool.left<paper.right+8;
    const ready=!currentState?.turning&&!currentState?.moving&&!currentState?.busy&&currentState?.view!=="shelf";
    if(ready&&!reviewMode&&!sheetMode&&nextFallback!==dictionaryFallback){
      dictionaryFallback=nextFallback;
      if(nextFallback&&(activeLookup||inspectedSentence)){drawerOpenedForFallback=true;openDrawer(false);}
      else if(drawerOpenedForFallback)closeDrawer();
    }
    dictionaryPaging.hidden=!ready||nextFallback||drawer.hidden===false||Boolean(reviewMode||sheetMode)||detailCount<2;
    if(!dictionaryPaging.hidden){
      dictionaryPaging.style.left=(tool.left+tool.right)*.5+"px";
      dictionaryPaging.style.top=tool.bottom-6+"px";
      get("room-dictionary-number").textContent=(detailIndex+1)+" / "+detailCount;
      get("room-dictionary-prev").disabled=detailIndex===0;
      get("room-dictionary-next").disabled=detailIndex===detailCount-1;
    }
    if(anchor){
      const button=get("room-anchor");
      button.style.left=Math.max(24,Math.min(w-24,anchor.x))+"px";
      button.style.top=Math.max(54,Math.min(h-42,anchor.y-9))+"px";
    }
    const text=scene?.detailText().join("\n")||"";
    if(text!==describedPage){describedPage=text;dictionaryText.textContent=text;}
    const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
    const sheetWidth=clamp(paper.right-paper.left,Math.min(352,w-26),w-26);
    const sheetHeight=clamp(paper.bottom-paper.top,Math.min(415,h-116),h-116);
    const sheetLeft=clamp((paper.left+paper.right-sheetWidth)/2,13,w-sheetWidth-13);
    const sheetTop=clamp((paper.top+paper.bottom-sheetHeight)/2,48,h-sheetHeight-62);
    if(compact){
      sheet.style.cssText="";
      for(const panel of [drawer,reviewTool])panel.style.cssText="";
      return;
    }
    if(!sheet.hidden){
      Object.assign(sheet.style,{left:sheetLeft+"px",top:sheetTop+"px",width:sheetWidth+"px",height:sheetHeight+"px"});
    }
    const panel=reviewTool.hidden?drawer:reviewTool;
    const roomAvailable=Math.max(0,w-Math.max(sheet.hidden?paper.right:sheetLeft+sheetWidth,0)-25);
    const preference=Number(widthInput.value);
    const width=clamp(Math.min(preference,roomAvailable),244,440);
    const x=clamp(Math.max((tool.left+tool.right-width)/2,Math.min(sheetLeft+sheetWidth+9,w-width-12)),12,w-width-12);
    const height=clamp(tool.bottom-tool.top+116,Math.min(327,h-121),h-121);
    const top=clamp((tool.top+tool.bottom-height)/2,51,h-height-61);
    if(!panel.hidden)Object.assign(panel.style,{left:x+"px",top:top+"px",width:width+"px",maxHeight:height+"px"});
  }

  function paragraphName(number){
    const label=byParagraph.get(number)?.[0]?.paragraphLabel;
    return label?label+" 段":"第 "+number+" 段";
  }
  function paragraphButton(action, text, label=text){
    const button=document.createElement("button");
    button.type="button";
    button.dataset.roomParagraphAction=action;
    button.textContent=text;
    button.setAttribute("aria-label",label);
    return button;
  }
  function positionParagraphs(paragraphs,width,height){
    marginControls.hidden=Boolean(!currentState||sheetMode||reviewMode||currentState.busy||currentState.turning);
    if(marginControls.hidden)return;
    const visible=paragraphs.filter(({x,y})=>x>16&&x<width+4&&y>49&&y<height-65);
    const next=new Map(visible.map((point)=>[point.number,point]));
    for(const row of marginControls.children){
      if(!next.has(Number(row.dataset.paragraph)))row.dataset.remove="";
    }
    for(const removed of marginControls.querySelectorAll("[data-remove]"))removed.remove();
    for(const point of visible){
      let row=marginControls.querySelector('[data-paragraph="'+point.number+'"]');
      if(!row){
        const label=paragraphName(point.number);
        row=document.createElement("div");
        row.dataset.paragraph=point.number;
        row.className="room-paragraph-notch";
        const index=byParagraph.get(point.number)?.[0]?.paragraphLabel||String(point.number);
        if(!material.sourceOnly)row.append(paragraphButton("pick",index,label+"选句"));
        row.append(paragraphButton("menu",material.sourceOnly?index:"⋯",label+"操作"));
        marginControls.append(row);
      }
      const at="translate("+Math.round(point.x*2)/2+"px,"+Math.round(point.y*2)/2+"px)";
      if(row.style.transform!==at)row.style.transform=at;
      const pick=row.querySelector('[data-room-paragraph-action="pick"]');
      const pressed=String(pickingSentence==="sentence"&&paragraphScope===point.number);
      if(pick&&pick.getAttribute("aria-pressed")!==pressed)pick.setAttribute("aria-pressed",pressed);
    }
    if(currentParaMenu!==null&&!next.has(currentParaMenu))closeParagraphMenu();
    positioned=next;
  }
  function closeParagraphMenu(){
    currentParaMenu=null;
    paragraphMenu.hidden=true;
  }
  function showParagraphMenu(point,keyboard){
    if(currentParaMenu===point.number){closeParagraphMenu();return;}
    currentParaMenu=point.number;
    const label=paragraphName(point.number);
    const pin=paragraphButton("bookmark","停在这里",label+" · 停在这里");
    paragraphMenu.replaceChildren(pin);
    if(completed&&paragraphTranslation(byParagraph.get(point.number))){
      const open=passages.has(point.number);
      const translation=paragraphButton("translate",open?"收起直译":"展开直译",label+(open?"收起直译":"展开直译"));
      translation.setAttribute("aria-expanded",String(open));
      paragraphMenu.append(translation);
    }
    paragraphMenu.hidden=false;
    paragraphMenu.style.left=Math.max(8,Math.min(point.x-122,stage.clientWidth-144))+"px";
    paragraphMenu.style.top=Math.min(point.y+13,stage.clientHeight-120)+"px";
    if(keyboard)pin.focus({preventScroll:true});
  }
  function reflow(anchor=scene?.currentAnchor(false)){
    if(!scene||displayed!==material)return;
    closePeek(true,true);
    scene.openChapter(chapter(),anchor,true);
  }
  function switchTranslation(paragraph,anchor){
    if(!completed||!paragraphTranslation(byParagraph.get(paragraph)))return;
    if(passages.has(paragraph))passages.delete(paragraph);
    else passages.add(paragraph);
    reflow(anchor);
  }
  function selectParagraphSentence(paragraph,keyboard=false){
    if(pickingSentence==="sentence"&&paragraphScope===paragraph){setPick(false);return;}
    setPick("sentence",paragraph);
    if(!keyboard)return;
    const choices=byParagraph.get(paragraph)?.map((sentence)=>{
      const button=document.createElement("button");
      button.type="button";
      button.textContent=sentence.display;
      button.onclick=()=>{setPick(false);inspectSentence(sentence);};
      return button;
    })||[];
    chooser.replaceChildren(...choices);
    chooser.hidden=false;
    choices[0]?.focus({preventScroll:true});
  }
  function wordAnchor(target){
    const keys=[];
    for(let i=target.start;i<=target.end;i++)keys.push(target.sentence+":"+i);
    return {getClientRects:()=>scene?.wordRects(keys)||[]};
  }
  function playTape(changedKey,peeling,next){
    if(tapeEffect){
      tapeEffect.finish();
      tapeEffect=null;
    }
    if(!changedKey||reduceMotion.matches){
      scene.markSet(next);
      return;
    }
    const span=(peeling?tapePainted:next);
    const keys=[...span].filter(([,key])=>key===changedKey).map(([key])=>key);
    const rects=scene.wordRects(keys);
    const layer=get("room-tape-effects");
    const nodes=rects.filter((rect)=>rect.width>1&&rect.right>0&&rect.left<stage.clientWidth).map((rect,index)=>{
      const node=document.createElement("i");
      const style=tapeShape(changedKey,index);
      Object.assign(node.style,{left:(rect.left-3)+"px",top:rect.top+"px",width:(rect.width+6)+"px",
        height:rect.height+"px",backgroundColor:style.color,clipPath:style.shape});
      layer.append(node);
      const frames=[
        {opacity:0,transform:"perspective(240px) rotateY(-30deg) scaleX(.05)"},
        {opacity:.85,transform:"perspective(240px) rotateY(7deg) scaleX(.82)",offset:.72},
        {opacity:.63,transform:"none"},
      ];
      if(peeling){
        frames.reverse();
        frames[1].offset=.28;
      }
      const effect=node.animate(frames,{duration:270,delay:index*30,easing:"cubic-bezier(.22,.66,.3,1)",fill:"both"});
      return {node,effect};
    });
    if(peeling||!nodes.length)scene.markSet(next);
    if(!nodes.length)return;
    const transition={
      finish(){
        if(tapeEffect!==transition)return;
        for(const {node,effect} of nodes){effect.cancel();node.remove();}
        scene.markSet(next);
        tapeEffect=null;
      },
    };
    tapeEffect=transition;
    Promise.allSettled(nodes.map(({effect})=>effect.finished)).then(()=>transition.finish());
  }
  let tapePainted=new Map();

  let drawerOpenedForFallback=false;
  const definitionText=([part,meaning,english,example])=>[part,meaning,english,example].filter(Boolean).join("　");
  function updateDetailsSummary(target,item,animate=true){
    if(!active||!scene||!target)return;
    const sections=[];
    const add=(title,lines,minFont)=>{if(lines.length)sections.push({title,lines,minFont});};
    if(item&&norm(target.text)!==norm(item.head))add("原文写法与词形",[target.text+" → "+item.head]);
    add("常用义项",item?.senses?.length?item.senses.map(definitionText):["本地词表暂无收录。"]);
    if(item?.definitions?.length)add("英英释义",item.definitions.map(definitionText));
    if(item?.variants?.length)add("其他词形",item.variants.map((entry)=>
      [entry.head,entry.type,...formSenses(entry).slice(0,2).map(definitionText)].filter(Boolean).join("　")));
    if(target.start===target.end){
      const {steps,related}=wordFormation(norm(target.text),item);
      add("构词来源",steps.length?steps.map(({word,base,affix,prefix,meaning,spelling})=>
        word+" ← "+(prefix?affix+" + "+base:base+" + "+affix)+"。"+meaning+(spelling?"。"+spelling:"")):
        item?.morph?[item.morph]:[]);
      add("同词族",related);
    }
    const companion=findCompanion(target);
    if(companion)add("搭配",[companion.text]);
    const near=confusableWords[norm(item?.head||target.text)];
    if(near){
      const entry=dictionary.words[near]||offlineEntry(near,near);
      add("易混形近词",[near+(entry?.senses?.[0]?"　"+entry.senses[0][1]:"")]);
    }
    scene.select(target.sentence+":"+target.start);
    scene.setDetail({label:target.start===target.end?"字典":"短语",title:item?.head||target.text,ipa:item?.ipa,sections},animate);
    get("room-inspector-mount").scrollTop=0;
    if(sheetMode==="questions"||dictionaryFallback){drawerOpenedForFallback=true;openDrawer(false);}
    syncMarkButton();
  }
  function updateSentenceSummary(sentence,restricted=false,animate=true){
    if(!active||!scene)return;
    const sections=[];
    const add=(title,lines,minFont)=>{if(lines.length)sections.push({title,lines,minFont});};
    if(restricted){
      add("选词填空",["这句含空格。作答完成后可以查看完整句子和讲解。"]);
    } else {
      add("意群对照",(sentence.chunks||[]).map(({en,zh})=>en+"\n"+zh),14);
      add("结构与指代",[sentence.grammar,sentence.gist].filter(Boolean),13);
      add("翻译步骤",sentence.steps||[],13);
      add("容易误读的地方",sentence.trap?[sentence.trap]:[],13);
      add("本句词语用法",contextualTargets(sentence).map(({text,entry})=>
        [text,entry.meaning,entry.use].filter(Boolean).join("　")),13);
      add(sentence.literal?"单句直译":"单句参考译文",[sentence.literal||sentence.zh].filter(Boolean));
      if(!sections.length)add("详解",["这句话暂未附解析。"]);
    }
    scene.select(null);
    scene.setDetail({label:"句子解析",title:restricted?sentence.display:sentence.en,sections},animate);
    get("room-inspector-mount").scrollTop=0;
    if(dictionaryFallback){drawerOpenedForFallback=true;openDrawer(false);}
    syncMarkButton();
  }

  function closeDrawer(){
    drawerOpenedForFallback=false;
    if(drawer.hidden)return;
    restoreDetails();
    drawer.hidden=true;
    get("room-details").setAttribute("aria-expanded","false");
    scene?.requestLayout();
  }
  function openDrawer(focus=true){
    if(!active||reviewMode||currentState?.busy||currentState?.turning||currentState?.view==="shelf")return;
    get("room-inspector-mount").append(details);
    drawer.hidden=false;
    if(focus)closePeek(true,true);
    get("room-details").setAttribute("aria-expanded","true");
    scene?.requestLayout();
    if(focus)get("room-drawer-close").focus({preventScroll:true});
  }
  function syncMarkButton(){
    const button=get("room-tape");
    const valid=activeLookup?.materialId===material.id;
    button.disabled=!valid||currentState?.turning||currentState?.busy||Boolean(reviewMode);
    button.textContent=valid&&marks.has(markKey(activeLookup))?"揭下贴纸":"贴上贴纸";
    const anchor=get("room-anchor"), latest=latestMark();
    anchor.hidden=!anchorBack&&!latest;
    anchor.disabled=Boolean(reviewMode||sheetMode||currentState?.turning||currentState?.moving);
    anchor.textContent=anchorBack?"↩":"📎︎";
    anchor.setAttribute("aria-label",anchorBack?"回到跳转前的位置":latest?"回到最新贴纸 "+latest.text:"回到最新贴纸");
    anchor.title=anchor.getAttribute("aria-label");
  }
  function renderDirectory(){
    const search=get("room-directory-filter").value.trim().toLowerCase();
    const chapters=books.roomChapters(roomBook()).filter(({title,description})=>
      !search||search.split(/\s+/).every((word)=>(title+" "+description).toLowerCase().includes(word)));
    const perPage=7, count=Math.max(1,Math.ceil(chapters.length/perPage));
    directoryPage=Math.max(0,Math.min(directoryPage,count-1));
    get("room-chapters").replaceChildren(...chapters.slice(directoryPage*perPage,(directoryPage+1)*perPage).map((chapter)=>{
      const row=document.createElement("li");
      const button=document.createElement("button"), title=document.createElement("b"), subtitle=document.createElement("small");
      button.type="button";button.dataset.roomChapter=chapter.id;
      if(chapter.id===material.id)button.setAttribute("aria-current","page");
      title.textContent=chapter.title;
      subtitle.textContent=[chapter.description,chapter.status].filter(Boolean).join(" · ");
      button.append(title,subtitle);row.append(button);
      return row;
    }));
    get("room-directory-page").textContent=chapters.length?(directoryPage+1)+" / "+count:"没有匹配的篇目";
    directory.querySelector('[data-room-directory="-1"]').disabled=directoryPage===0;
    directory.querySelector('[data-room-directory="1"]').disabled=directoryPage>=count-1;
  }
  function closeSheet(focus=false){
    if(!sheetMode)return false;
    const previous=sheetMode;
    sheetMode="";
    restoreQuestions();
    if(previous==="match"){
      matching.hidden=true;
      restoreMatching();
    }
    sheet.hidden=true;
    closePeek(true,true);
    scene?.setSheet(false);
    stage.removeAttribute("data-room-sheet");
    updateTranscript();
    get("room-contents").setAttribute("aria-expanded","false");
    get("room-questions").setAttribute("aria-expanded","false");
    get("room-match").setAttribute("aria-expanded","false");
    if(focus)get({questions:"room-questions",contents:"room-contents",match:"room-match"}[previous]).focus({preventScroll:true});
    return true;
  }
  function openSheet(mode,focus=true){
    if(!scene||reviewMode||currentState?.busy||currentState?.turning||currentState?.view==="shelf")return;
    if(sheetMode===mode){
      if(focus)closeSheet(true);
      return;
    }
    closeSheet();
    articleReview.close();
    closeDrawer();
    closeParagraphMenu();
    setPick(false);
    sheetMode=mode;
    stage.dataset.roomSheet=mode;
    sheet.hidden=false;
    scene.setSheet(true);
    updateTranscript();
    get("room-sheet-label").textContent={questions:"本篇试题",contents:"目录",match:"易混词连线"}[mode];
    get("room-questions").setAttribute("aria-expanded",String(mode==="questions"));
    get("room-contents").setAttribute("aria-expanded",String(mode==="contents"));
    get("room-match").setAttribute("aria-expanded",String(mode==="match"));
    directory.hidden=mode!=="contents";
    const mount=get("room-questions-mount");
    mount.hidden=mode!=="questions";
    const matchMount=get("room-match-mount");
    matchMount.hidden=mode!=="match";
    if(mode==="questions"){
      flushReadingPosition();
      startCurrentPassage();
      mount.append(questions);
      refreshTapes();
    } else if(mode==="match"){
      matchMount.append(matching);
      matching.hidden=false;
      if(matchRound.length)drawMatchLines();else startMatchRound();
    } else {
      const index=books.roomChapters(roomBook()).findIndex(({id})=>id===material.id);
      directoryPage=Math.max(0,Math.floor(index/7));
      get("room-directory-filter").value="";
      renderDirectory();
    }
    scene.requestLayout();
    if(focus)get("room-sheet-close").focus({preventScroll:true});
  }
  function setReviewTool(mode){
    if(!active||!scene)return;
    if(reviewMode===mode)return;
    if(reviewMode==="all"){
      allReview.hidden=true;
      restoreAllReview();
    } else if(reviewMode==="article"){
      restoreReview();
    }
    if(mode){
      closeSheet();
      closeDrawer();
      setPick(false);
      if(!reviewMode)reviewAnchor=scene.currentAnchor(true);
      get("room-review-mount").append(mode==="all"?allReview:recall);
      if(mode==="all"){
        allReview.hidden=false;
        renderReview();
      }
      reviewTool.hidden=false;
    } else {
      reviewTool.hidden=true;
      scene.highlightReview([]);
      if(reviewAnchor)scene.seek(reviewAnchor);
      reviewAnchor="";
    }
    reviewMode=mode;
    get("room-review-return").hidden=mode!=="all";
    get("room-review").setAttribute("aria-pressed",String(Boolean(mode)));
    scene.setReview(Boolean(mode));
    if(mode)stage.dataset.roomReview=mode;
    else stage.removeAttribute("data-room-review");
    if(currentState)renderStatus(currentState);
  }
  function updateReview(show){
    if(show)setReviewTool("article");
    else if(reviewMode==="article")setReviewTool("");
  }
  function openAllReview(){
    if(!active)return false;
    articleReview.close();
    setReviewTool("all");
    get("room-review-return").focus({preventScroll:true});
    return true;
  }

  function onWord(key,action){
    if(!active||reviewMode)return;
    if(action==="dictionary"){
      if(!dictionaryPaging.hidden)dictionaryPaging.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
      else if(dictionaryFallback)drawer.hidden?openDrawer():closeDrawer();
      return;
    }
    const token=byWord.get(key);
    const sentence=token&&bySentence.get(token.sentence);
    if(!sentence)return;
    closeParagraphMenu();
    if(action==="mark"){
      if(pickingSentence||skipDoubleClick?.key===key&&performance.now()-skipDoubleClick.when<395)return;
      const target=wordTarget(sentence,token.index);
      if(!activeLookup||wordSpanKey(activeLookup)!==wordSpanKey(target))showLookup(target);
      toggleMark(target);
      notify(marks.has(markKey(target))?"已贴上 "+target.text:"已揭下 "+target.text);
    } else if(pickingSentence==="sentence"){
      const scope=paragraphScope;
      setPick(false);
      if(scope===null||scope===sentence.paragraph){
        skipDoubleClick={key,when:performance.now()};
        inspectSentence(sentence);
      }
      else {
        const target=wordTarget(sentence,token.index);
        showLookup(target,wordAnchor(target));
      }
    } else {
      const target=wordTarget(sentence,token.index);
      showLookup(target,wordAnchor(target));
    }
  }
  function onSpan(first,last){
    const from=byWord.get(first),to=byWord.get(last);
    if(!from||!to||from.sentence!==to.sentence)return;
    const sentence=bySentence.get(from.sentence);
    const target=makeTarget(sentence,Math.min(from.index,to.index),Math.max(from.index,to.index));
    setPick(false);
    showLookup(target,wordAnchor(target));
  }

  function applyChapter(anchor){
    tapeEffect?.finish();
    closeSheet();
    closeDrawer();
    closeParagraphMenu();
    marginControls.replaceChildren();
    positioned.clear();
    displayed=material;
    tapePainted=highlighted();
    scene.openChapter(chapter(),anchor);
    const sentence=bySentence.get(inspectedSentence?.dataset.sentence);
    if(activeLookup?.materialId===material.id){
      updateDetailsSummary(activeLookup,dictionaryEntry(activeLookup),false);
    } else if(sentence){
      updateSentenceSummary(sentence,hasRestrictedBlank(sentence),false);
    } else {
      scene.setDetail(null,false);
    }
    setPick(false);
    renderShelf();
    syncMarkButton();
  }
  function openBook(id){
    if(!active)return;
    const selected=bookList().find((book)=>book.id===id);
    if(!selected?.resume){notify("这本书还没有篇目，可以到「管理资料」添加。");return;}
    if(id===roomBook()&&currentState?.view==="shelf"){scene.backToDesk();return;}
    openMaterial(selected.resume,{book:id});
  }
  function initialize(){
    if(!loading){
      loading=createRoomScene(canvas,{paper:texture("--room-paper"),leather:texture("--room-leather"),
        onWord,onSpan,onOpenBook:openBook,onPosition:(key)=>{if(active)rememberReadingWord(original(key));},
        onState:renderStatus,onLayout:layout,cameraSettings,onCameraChange:(value)=>{
          cameraSettings=value;
          updateLock();
          clearTimeout(cameraSave);
          cameraSave=setTimeout(saveCamera,225);
        }}).then((value)=>{
        scene=value;
        scene.setLocked(locked);
        return value;
      }).catch((error)=>{
        loading=null;throw error;
      });
    }
    return loading;
  }
  function saveCamera(){
    clearTimeout(cameraSave);
    if(cameraSettings){
      try{localStorage.setItem(cameraViewKey,JSON.stringify(cameraSettings));}catch{}
    }
  }
  async function present({firstShelf=false}={}){
    if(!material||unavailable)return;
    if(active){
      if(scene){
        if(reviewMode==="all")setReviewTool("");
        const anchor=pendingAnchor||savedPlace();
        pendingAnchor="";
        if(displayed!==material||roomBook()!==shownBook){
          applyChapter(anchor);
          shownBook=roomBook();
        } else {
          closeSheet();
          if(currentState?.view==="shelf")scene.backToDesk();
          if(anchor)scene.seek(anchor);
        }
      }
      return;
    }
    flushReadingPosition(true);
    suspendReadingTracking();
    closePeek(true,true);
    active=true;
    for(const node of previousNodes){node.inert=true;node.setAttribute("data-room-background","");}
    get("room-clock-mount").append(clock);
    get("room-appearance-mount").append(floatMenu);
    get("room-dictionary-width-label").hidden=false;
    stage.append(get("peek"));
    stage.hidden=false;
    nav.hidden=shelf.hidden=true;
    stage.dataset.roomView="loading";
    get("room-book-title").textContent="";
    get("room-state").textContent="正在打开书房";
    get("room-shelf-toggle").disabled=true;
    try{
      await initialize();
      if(!active)return;
      scene.show();
      applyChapter(pendingAnchor||savedPlace());
      shownBook=roomBook();
      pendingAnchor="";
      if(firstShelf)scene.openShelf(true);
      if(!stage.contains(document.activeElement))get("room-shelf-toggle").focus({preventScroll:true});
    } catch(error){
      if(!active)return;
      unavailable=true;
      leave();
      flash("当前浏览器无法显示三维书房，已打开兼容阅读。");
      console.warn("3D reader:",error?.message);
    }
  }
  function leave(){
    if(!active)return;
    articleReview.close();
    setReviewTool("");
    active=false;
    closeSheet();
    closeDrawer();
    restoreReview();
    restoreClock();
    restoreMenu();
    restorePeek();
    get("room-dictionary-width-label").hidden=true;
    setAppearanceOpen(false);
    closePeek(true,true);
    closeParagraphMenu();
    tapeEffect?.finish();
    scene?.hide();
    for(const node of previousNodes){node.inert=false;node.removeAttribute("data-room-background");}
    stage.hidden=true;
    setPick(false);
    notify("");
    displayed=null;
    pendingAnchor="";
    currentState=null;
    anchorBack=null;describedPage="";
  }
  function toShelf(){
    if(!scene||currentState?.turning||currentState?.moving||currentState?.busy)return;
    closeMenus();
    articleReview.close();
    setReviewTool("");
    closeSheet();
    closeDrawer();
    setPick(false);
    if(currentState?.view==="shelf")scene.backToDesk();
    else {renderShelf();scene.openShelf();}
  }
  function changePage(action,resetAnchor=true){
    if(resetAnchor)anchorBack=null;
    closeMenus();
    closeSheet();
    closeParagraphMenu();
    closePeek(true,true);
    tapeEffect?.finish();
    setPick(false);
    action();
  }
  get("room-details").onclick=()=>{
    closeMenus();
    if(drawer.hidden){drawerOpenedForFallback=false;openDrawer();}
    else closeDrawer();
  };
  get("room-dictionary-prev").onclick=()=>scene?.pageDetail(-1);
  get("room-dictionary-next").onclick=()=>scene?.pageDetail(1);
  dictionaryPaging.addEventListener("keydown",(event)=>{
    if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
    event.preventDefault();
    scene?.pageDetail(event.key==="ArrowLeft"?-1:1);
  });
  get("room-drawer-close").onclick=()=>{
    closeDrawer();
    get("room-tools-menu").querySelector("summary").focus({preventScroll:true});
  };
  get("room-sheet-close").onclick=()=>closeSheet(true);
  get("room-shelf-toggle").onclick=toShelf;
  get("room-manage").onclick=()=>get("library-tab").click();
  get("room-appearance").onclick=()=>{closeMenus();setAppearanceOpen(floatMenu.hidden,floatMenu.hidden);};
  for(const menu of menus)menu.addEventListener("toggle",()=>{
    if(menu.open)for(const other of menus)if(other!==menu&&!other.contains(menu))other.open=false;
  });
  widthInput.oninput=()=>{
    if(layoutState)layout(layoutState);
    try{localStorage.setItem(widthKey,JSON.stringify(Number(widthInput.value)));}catch{}
  };
  marginControls.onclick=(event)=>{
    const button=event.target.closest("[data-room-paragraph-action]");
    const point=positioned.get(Number(button?.closest("[data-paragraph]")?.dataset.paragraph));
    if(!point)return;
    if(button.dataset.roomParagraphAction==="pick"){
      closeParagraphMenu();
      selectParagraphSentence(point.number,event.detail===0);
    } else showParagraphMenu(point,event.detail===0);
  };
  paragraphMenu.onclick=(event)=>{
    const action=event.target.closest("[data-room-paragraph-action]")?.dataset.roomParagraphAction;
    const point=positioned.get(currentParaMenu);
    if(!action||!point)return;
    closeParagraphMenu();
    if(action==="translate")switchTranslation(point.number,point.key);
    else if(action==="bookmark"){rememberReadingWord(original(point.key),true);scene.requestLayout();}
    if(event.detail===0)marginControls.querySelector('[data-paragraph="'+point.number+'"] [data-room-paragraph-action="menu"]')?.focus({preventScroll:true});
  };
  stage.addEventListener("pointerdown",(event)=>{
    if(!event.target.closest("#room-paragraphs,#room-paragraph-menu"))closeParagraphMenu();
    if(!event.target.closest(".room-menu"))closeMenus();
    if(event.target===canvas)closePeek(true,true);
  });
  shelf.onclick=(event)=>{
    const button=event.target.closest("[data-room-book]");
    if(button)scene?.takeBook(button.dataset.roomBook);
  };
  get("room-directory-filter").oninput=()=>{directoryPage=0;renderDirectory();};
  directory.onclick=(event)=>{
    const entry=event.target.closest("[data-room-chapter]");
    if(entry){
      closeSheet();
      openMaterial(entry.dataset.roomChapter,{book:roomBook()});
      return;
    }
    const button=event.target.closest("[data-room-directory]");
    if(button){directoryPage+=Number(button.dataset.roomDirectory);renderDirectory();}
  };
  for(const button of focusControls)button.onclick=()=>changePage(()=>
    scene?.focus(button.dataset.roomFocus,button.dataset.roomFocus==="right"));
  get("room-prev").onclick=()=>changePage(()=>scene?.step(-1));
  get("room-next").onclick=()=>changePage(()=>{
    if(!currentState||currentState.canNext||currentState.moving||currentState.turning){scene?.step(1);return;}
    if(material.questions.length)openSheet("questions");
    else get("room-finish-reading").click();
  });
  get("room-phrase").onclick=()=>{closeSheet();setPick(pickingSentence==="phrase"?false:"phrase");};
  get("room-tape").onclick=()=>{
    if(!activeLookup)return;
    const target=activeLookup;toggleMark(target);
    notify(marks.has(markKey(target))?"已贴上 "+target.text:"已揭下 "+target.text);
  };
  get("room-anchor").onclick=()=>{
    if(anchorBack){
      const back=anchorBack;anchorBack=null;
      if(back.id!==material.id){pendingAnchor=back.key;openMaterial(back.id,{book:back.book});}
      else scene?.seek(back.key);
    } else if(latestMark()){
      anchorBack={id:material.id,book:roomBook(),key:scene?.currentAnchor(true)};
      get("reading-anchor").click();
    }
    syncMarkButton();
  };
  get("room-questions").onclick=()=>openSheet("questions");
  get("room-finish-reading").onclick=()=>{
    if(completed)toggleCloseRead();
    else finishPassage();
  };
  get("room-review").onclick=()=>{
    closeMenus();
    if(reviewMode==="all")setReviewTool("");
    else if(articleReview.active())articleReview.close();
    else articleReview.open();
  };
  get("room-review-return").onclick=()=>{setReviewTool("");focusReviewMenu();};
  get("room-contents").onclick=()=>openSheet("contents");
  get("room-match").onclick=()=>{closeMenus();openSheet("match");};
  get("room-lock").onclick=()=>{
    locked=!locked;
    scene?.setLocked(locked);
    updateLock();
    saveCamera();
    try{localStorage.setItem(cameraLockKey,JSON.stringify(locked));}catch{}
  };
  get("room-zoom-in").onclick=()=>scene?.zoom(.9,true);
  get("room-zoom-out").onclick=()=>scene?.zoom(1/.9,true);
  get("room-reset-view").onclick=get("room-reset-near").onclick=()=>{closeMenus();scene?.resetView();};
  window.addEventListener("pagehide",saveCamera);

  document.addEventListener("keydown",(event)=>{
    if(!active||document.querySelector("dialog[open]")||event.metaKey||event.ctrlKey||event.altKey)return;
    if(event.key==="Escape"){
      if(event.target.closest("#article-review-settings[open]"))return;
      event.preventDefault();event.stopImmediatePropagation();
      if(scene?.cancelDrag())return;
      if(menus.some((menu)=>menu.open)){closeMenus();return;}
      if(!floatMenu.hidden){setAppearanceOpen(false,true);return;}
      if(!get("peek").hidden){closePeek(true,true);return;}
      if(!paragraphMenu.hidden){closeParagraphMenu();return;}
      if(articleReview.active()){articleReview.close();focusReviewMenu();return;}
      if(reviewMode==="all"){setReviewTool("");focusReviewMenu();return;}
      if(!drawer.hidden){closeDrawer();return;}
      if(closeSheet(true))return;
      if(pickingSentence){setPick(false);return;}
      toShelf();
    } else if(drawer.hidden&&floatMenu.hidden&&!menus.some((menu)=>menu.open)&&!sheetMode&&!reviewMode&&
        !event.target.closest("#room-dictionary-paging,input,textarea,select")&&
        currentState?.view!=="shelf"&&["ArrowRight","ArrowLeft","PageUp","PageDown"].includes(event.key)){
      event.preventDefault();event.stopImmediatePropagation();
      if(event.key==="ArrowRight")get("room-next").click();
      else if(event.key==="ArrowLeft")get("room-prev").click();
      else changePage(()=>scene?.flip(event.key==="PageDown"?1:-1));
    }
  },true);
  canvas.addEventListener("webglcontextlost",(event)=>{
    event.preventDefault();
    unavailable=true;
    if(active){leave();flash("三维画面已中断，已打开兼容阅读。");}
  });
  canvas.addEventListener("webglcontextrestored",()=>{unavailable=false;});

  return {
    present,leave,closeSheet,updateReview,openAllReview,
    active:()=>active,
    lookup:updateDetailsSummary,sentence:updateSentenceSummary,
    questionNote(){
      get("room-inspector-mount").scrollTop=0;
      openDrawer(false);
    },
    peekBounds(){
      const pane=sheetMode==="questions"?get("room-questions-mount"):canvas;
      return pane.getBoundingClientRect();
    },
    appearanceChanged(){if(active)reflow();},
    refreshCompletion(){
      get("room-finish-reading").hidden=Boolean(material.questions.length);
      get("room-finish-reading").textContent=completed?"精读状态":"本篇读完";
      get("room-finish-reading").setAttribute("aria-label",completed?"切换本篇精读完成状态":"本篇读完");
      closeParagraphMenu();
    },
    refreshMarks(changedKey,peeling){
      if(!active)return;
      const next=highlighted();
      if(scene)playTape(changedKey,peeling,next);
      tapePainted=next;
      syncMarkButton();
    },
    reviewWord(nodes,animate){
      if(!active)return;
      const keys=nodes.map((node)=>node.dataset.token).filter(Boolean);
      scene?.highlightReview(keys);
      return new Promise((resolve)=>{
        if(!scene?.seek(keys[0],resolve,animate))resolve();
      });
    },
    goTo(node){
      if(!active)return false;
      if(node.closest("#questions")){
        openSheet("questions",false);
        node.scrollIntoView({block:"nearest",behavior:"instant"});
        return true;
      }
      const token=node.dataset.token||node.querySelector("[data-token]")?.dataset.token;
      if(!token)return false;
      closeSheet();
      if(!scene){pendingAnchor=token;return true;}
      scene.select(token);
      return scene.seek(token);
    },
  };
}
