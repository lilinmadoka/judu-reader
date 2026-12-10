import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath,pathToFileURL} from "node:url";

const root=fileURLToPath(new URL("..",import.meta.url));
const out=resolve(process.argv[2]||join(root,"dist/dictionary-preview-audit"));
const baselineRoot=process.argv[3];
const stagedCore=process.argv[4];
const stagedWink=process.argv[5];
const profile=await mkdtemp(join(tmpdir(),"judu-dictionary-browser-"));
const shots=join(out,"screenshots");
await mkdir(shots,{recursive:true});
const chromePath=process.env.CHROME_PATH||(process.platform==="darwin"?
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"chromium");
const demo=(name)=>readFile(join(root,"docs/research/dictionary-preview",name),"utf8").then(JSON.parse);
const [original,foreign]=await Promise.all([demo("preview-reading.json"),demo("preview-japanese.json")]);
const choices="ABCDEFGHIJKLMNO".split("");
const protectedPack={format:"judu-cet4",version:1,paper:{id:"cet4_2027_06_1"},
  sections:[{type:"a",wordBank:choices.map((letter,i)=>({letter,word:"selection"+i})),
    sentences:[{id:"s1",paragraph:1,en:"The publisher will issue a notice tomorrow.",
      displayEn:"The publisher will issue a notice. "+Array.from({length:10},(_,i)=>"___"+(26+i)+"___").join(" "),
      phrases:[{text:"issue",meaning:"隐藏的考试释义"}]}],
    questions:choices.slice(0,10).map((answer,i)=>({id:String(26+i),answer}))}]};
const studyId=original.paper.id+":reading",foreignId=foreign.paper.id+":reading";
const processes=[];
const requests=[];
const result={baseline:{},preview:{},checks:[]};
let chrome,socket,index=0;
const calls=new Map();
async function start(dir) {
  const python='from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler\n'+
    'class Server(ThreadingHTTPServer): request_queue_size=32\n'+
    'with Server(("127.0.0.1",0),SimpleHTTPRequestHandler) as server:\n print(server.server_port,flush=True)\n server.serve_forever()';
  const child=spawn(process.env.PYTHON||"python3",["-u","-c",python],{cwd:dir,stdio:["ignore","pipe","ignore"]});
  processes.push(child);
  const [port]=await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Preview server exited");})]);
  return "http://127.0.0.1:"+String(port).trim();
}
function cmd(method,params={}) {
  return new Promise((resolve,reject)=>{
    const id=++index;
    const timer=setTimeout(()=>{calls.delete(id);reject(Error("CDP timeout "+method));},25000);
    calls.set(id,({error,result})=>{clearTimeout(timer);error?reject(Error(error.message)):resolve(result);});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function js(expression) {
  const {result,exceptionDetails}=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(exceptionDetails?.exception) throw Error(exceptionDetails.exception.description);
  if(exceptionDetails) throw Error(exceptionDetails.text);
  return result.value;
}
async function until(fn,reason) {
  const end=Date.now()+9000;
  while(Date.now()<end){
    const value=await fn();
    if(value) return value;
    await delay(35);
  }
  throw Error("Timed out: "+reason);
}
const ready=()=>until(()=>js("typeof articleReview!==\"undefined\" && Boolean(material)").catch(()=>false),"reader starts");
const where=(id,text,n=0)=>`wordFrom(${JSON.stringify(id)},${JSON.stringify(text)},${n})`;
const lookup=(id,text,n=0)=>js(`showWord(${where(id,text,n)})`);
const find=selector=>`document.querySelector(${JSON.stringify(selector)})`;
const click=selector=>js(find(selector)+".click()");
async function pointerClick(selector){
  const coords=await js(`(()=>{const r=${find(selector)}.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",...coords});
  await cmd("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...coords});
  await cmd("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...coords});
}
const content=selector=>js(find(selector)+".textContent");
const select=id=>js(`openMaterial(${JSON.stringify(id)})`);
const geometry=(width,height)=>cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
const check=name=>result.checks.push(name);
async function shot(name) {
  await delay(210);
  const {data}=await cmd("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
  await writeFile(join(shots,name+".png"),Buffer.from(data,"base64"));
}
const navigation=()=>until(()=>js('performance.getEntriesByType("navigation")[0]?.domInteractive'),"navigation domInteractive");
const quantiles=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  return {n:values.length,p50:sorted[Math.ceil(values.length*.5)-1],p95:sorted[Math.ceil(values.length*.95)-1]};
};
const cold=key=>js("(()=>{const t=performance.now();showWord("+key+");return performance.now()-t;})()");
async function prepare() {
  await js(`(()=>{
    for (const raw of ${JSON.stringify([original,foreign,protectedPack])}) {
      const pack=decodePaperPack(raw);storedPapers.set(pack.id,pack);
    }
    catalogue=paperCatalogue();
    window.wordFrom=(id,text,n=0)=>{
      const sentence=bySentence.get(id);
      const positions=sentence.words.map((item,i)=>({item,i})).filter(({item})=>item.text.toLowerCase()===text.toLowerCase());
      const position=positions[n]?.i;
      if(position==null) throw Error("Missing fixture "+id+":"+text);
      return {target:wordTarget(sentence,position),node:bySentencePosition.get(id+":"+position)};
    };
    window.showWord=({target,node})=>showLookup(target,node);
    window.layoutStudy=async paged=>{
      folioInput.checked=paged;
      folioInput.dispatchEvent(new Event("change",{bubbles:true}));
      await new Promise(requestAnimationFrame);
    };
    readerSettings.autoPronounce=false;
    readerSettings.reviewPronounce=false;
    openMaterial(${JSON.stringify(studyId)});
  })()`);
  await js("layoutStudy(false)");
}
const measured=`(async()=>{
  const count=126, words=[
    ["s1","issue"],["s2","issue"],["s3","run"],["s4","record"],["s5","found"],["s6","leaves"],["s7","crane"]
  ];
  const rows=[];
  for(let i=0;i<count;i++){
    const item=wordFrom(...words[i%words.length]);
    const t=performance.now();
    showWord(item);
    const logic=performance.now()-t;
    await new Promise(requestAnimationFrame);
    rows.push({logic,frame:performance.now()-t});
  }
  return rows;
})()`;
const aggregate=rows=>({syncMs:quantiles(rows.map(row=>row.logic)),nextFrameMs:quantiles(rows.map(row=>row.frame))});
async function stop(child) {
  if (!child.pid||child.exitCode!==null||child.signalCode!==null) return;
  const exited=once(child,"exit");
  child.kill();
  await exited;
}
try{
  const base=await start(root);
  const previous=baselineRoot && await start(baselineRoot);
  chrome=spawn(chromePath,["--headless=new","--remote-debugging-port=0","--disable-background-networking",
    "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
  processes.push(chrome);
  await once(chrome,"spawn");
  const port=await until(()=>readFile(join(profile,"DevToolsActivePort"),"utf8").then(x=>x.split("\n")[0],()=>null),"Chrome startup");
  const tabs=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  socket=new WebSocket(tabs.find(x=>x.type==="page").webSocketDebuggerUrl);
  socket.addEventListener("message",({data})=>{
    const message=JSON.parse(data);
    if(message.id){calls.get(message.id)?.(message);calls.delete(message.id);}
    if(message.method==="Network.requestWillBeSent") requests.push(message.params.request.url);
  });
  await once(socket,"open");
  await cmd("Page.enable");await cmd("Network.enable");
  await cmd("Page.addScriptToEvaluateOnNewDocument",{source:`window.lexLong=[];
    if(PerformanceObserver.supportedEntryTypes.includes("longtask"))new PerformanceObserver(x=>lexLong.push(...x.getEntries().map(e=>e.duration))).observe({type:"longtask",buffered:true});`});
  await geometry(1420,940);
  result.browser=(await cmd("Browser.getVersion")).product;
  result.runtime={node:process.version,platform:process.platform,arch:process.arch};
  let legacyBackup;
  if(previous) {
    await cmd("Page.navigate",{url:previous+"/index.html"});
    await ready();
    result.baseline.coldDOM=await navigation();
    await prepare();
    result.baseline.firstLookupMs=await cold(where("s1","issue"));
    await shot("01-base-issue");
    await lookup("s3","run");
    await shot("02-base-run");
    await click("#inspect-dictionary-search");
    await shot("03-base-dictionary");
    await js('get("dictionary-search").close()');
    Object.assign(result.baseline,aggregate(await js(measured)));
    result.baseline.longTasksMs=await js("lexLong");
    legacyBackup=await js(`(()=>{
      const target=wordFrom("s4","record").target;
      toggleMark(target);
      gradeRecall(target.cardKey,"remembered",new Date(Date.now()-86400000*8));
      changeWordLearning("issuer",material.id,true);
      setWordIgnore("record","reward",true);
      rememberReadingWord(wordFrom("s4","record").node,true);
      return backupSnapshot();
    })()`);
    assert.equal(legacyBackup.reading.marks[0][1].cardKey,"record");
  }

  await cmd("Page.navigate",{url:base+"/index.html?word-analysis=1"});
  await ready();
  result.preview.coldDOM=await navigation();
  await prepare();
  result.preview.firstLookupMs=await cold(where("s1","issue"));
  await until(()=>js('Boolean(get("lookup-signal"))'),"first optional local Worker");
  await shot("04-preview-issue");
  await lookup("s2","issue");
  await until(()=>js('get("lookup-signal")?.textContent.includes("动词")'),"verb signal");
  result.preview.verbPopupNearWord=await js('!get("peek").hidden');
  if(result.preview.verbPopupNearWord) assert.match(await content("#peek"),/名词[\s\S]*动词/);
  await shot("05-preview-issue-verb");
  if(!result.preview.verbPopupNearWord){
    await lookup("s1","meeting");
    result.preview.inlinePopout=await js('!get("peek").hidden');
    if(result.preview.inlinePopout) await shot("20-preview-inline");
  }
  assert(result.preview.verbPopupNearWord || result.preview.inlinePopout,"an available local slot should keep the popup near the paper");
  await lookup("s3","run");
  assert.match(await js('get("peek").textContent+get("peek-dock").textContent'),/奔跑；经营；运行/);
  assert(await js('Boolean(get("inspect-content").querySelector(\'[data-lex-pos="名词"]\'))'));
  await shot("06-preview-run");
  await click("#inspect-dictionary-search");
  assert.equal(await js("document.activeElement.id"),"dictionary-search-input");
  assert(!/词形参考/.test(await content("#dictionary-search-result")));
  await shot("07-preview-dictionary");
  await cmd("Input.dispatchKeyEvent",{type:"rawKeyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await until(()=>js('!get("dictionary-search").open && document.activeElement.id==="inspect-dictionary-search"'),"Esc returns focus");
  check("Live popup and inspector preserve multiple same-POS run meanings and standalone focus");

  if(legacyBackup) {
    const backup=JSON.stringify(legacyBackup);
    await js(`restoreReadingBackup(${backup});restoreReadingBackup(${backup});`);
    const match=await js(`(()=>{
      const backup=${backup}, rows=backup.reading;
      const unchanged=(name,map)=>rows[name].every(([id,value])=>JSON.stringify(map.get(id))===JSON.stringify(value));
      const sameMarks=rows.marks.every(([id,saved])=>{
        const current=marks.get(id);
        return current && ["materialId","sentence","sourceText","start","end","text","cardKey","language"].every(field=>current[field]===saved[field]);
      });
      return {marks:sameMarks,memory:unchanged("reviewMemory",reviewMemory),
        learning:unchanged("wordLearning",wordLearning),ignores:unchanged("wordIgnores",wordIgnores),
        resume:resolveReadingPosition(books.position(material.id))?.sentence.id};
    })()`);
    assert.deepEqual(match,{marks:true,memory:true,learning:true,ignores:true,resume:"s4"});
    result.preview.oldBackup=match;
  }
  await lookup("s4","record",0);
  const a=await js('({key:activeLookup.cardKey,id:markKey(activeLookup),span:currentLookupOccurrence(activeLookup)?.spans[0]})');
  await lookup("s4","record",1);
  const b=await js('({key:activeLookup.cardKey,id:markKey(activeLookup),span:currentLookupOccurrence(activeLookup)?.spans[0]})');
  assert.equal(a.key,b.key);
  assert.notEqual(a.id,b.id);
  assert.notDeepEqual(a.span,b.span);
  await until(()=>js('Boolean(get("lookup-signal"))'),"preserve focused action for the second record");
  await pointerClick("#mark-entry");
  assert(await js(`marks.has(${JSON.stringify(b.id)}) && marks.has(${JSON.stringify(a.id)})`));
  await shot("08-preview-record-marked");
  const rapid=await js(`(()=>{
    // A queued lookup competes with the rightmost click on an entirely different target.
    for(let i=0;i<26;i++)showWord(wordFrom("s4","record",i%2));
    showWord(wordFrom("s6","leaves"));
    return lookupGeneration;
  })()`);
  await until(()=>js('Boolean(get("lookup-signal"))&&!lookupPending'),"last occurrence completes");
  assert.equal(await js("lookupGeneration"),rapid);
  assert.match(await content("#lookup-signal"),/leave/);
  assert.equal(await js("activeLookup.text"),"leaves");
  await shot("09-preview-leaves");
  await lookup("s5","found");
  assert.match(await content("#inspect-content"),/find[\s\S]*过去式/);
  await shot("10-preview-found");
  await lookup("s7","crane");
  assert.match(await content("#inspect-content"),/鹤[\s\S]*起重机/);
  await shot("11-preview-crane");
  await lookup("s8","extraordinarily");
  await shot("12-preview-long-word");
  await lookup("s3","manager");
  assert.match(await content("#inspect-content"),/经理|管理/);
  await shot("13-preview-ordinary");
  await lookup("s9","zelvarium");
  assert.match(await content("#inspect-content"),/暂未收录/);
  assert(await js('Boolean(document.querySelector("[data-lookup-search]"))'));
  await shot("14-preview-unknown");
  await lookup("s9","figure");
  assert.match(await content("#lookup-companion"),/figure out/);
  await click("#lookup-companion");
  assert.equal(await js("activeLookup.text"),"figure out");
  assert.equal(await js("get('inspect-content').querySelectorAll('[data-lookup-part]').length"),2);
  await shot("15-preview-phrase");
  check("Actual mixed cases, occurrence identity, legacy marks and no stale active Worker response");

  await lookup("s1","issue");
  await until(()=>js('!!document.querySelector("#inspect-content [data-word-ignore]")'),"related words");
  const ignored=await js(`(()=>{
    const button=get("inspect-content").querySelector("[data-word-ignore]");
    const target=button.closest("[data-related-word]").dataset.relatedWord,other=button.dataset.wordIgnore;
    button.click();return {target,other,record:wordIgnores.get(JSON.stringify([target,other]))};
  })()`);
  assert.equal(ignored.record.target,ignored.target);
  assert.equal(ignored.record.other,ignored.other);
  assert.equal(ignored.record.active,true);
  await click("#inspect-dictionary-search");
  const learned=await js(`(()=>{
    const button=get("dictionary-search-result").querySelector(".related-self [data-word-learn]");
    if(!button||button.disabled) return null;
    const id=button.dataset.wordLearn;
    button.click(); return {id,record:wordLearning.get(id)};
  })()`);
  assert(learned?.record?.active, "independent search retains its real learning target");
  await js('get("dictionary-search").close()');
  const baselineMemory=await js("JSON.stringify([...reviewMemory])");
  await js('get("review-tab").click()');
  assert(await js("articleReview.active()"));
  const reviewGeneration=await js("lookupGeneration");
  await lookup("s1","issue");
  assert.equal(await js("lookupGeneration"),reviewGeneration);
  assert(!await js('Boolean(get("lookup-signal"))'));
  assert.equal(await js("JSON.stringify([...reviewMemory])"),baselineMemory);
  await js("articleReview.close()");
  await select("cet4_2027_06_1:a");
  assert.equal(await js("analysisVisible(bySentence.get('s1'))"),false);
  const protectionGeneration=await js("lookupGeneration");
  await lookup("s1","issue");
  assert.equal(await js("lookupGeneration"),protectionGeneration);
  assert.doesNotMatch(await content("#inspect-content"),/隐藏的考试释义/);
  await select(foreignId);
  await lookup("s1","辞書");
  assert.match(await content("#inspect-content"),/词典[\s\S]*资料词汇表/);
  await shot("16-preview-japanese");
  await click("#inspect-dictionary-search");
  assert.match(await content("#dictionary-search-result"),/词典/);
  await js('get("dictionary-search").close()');
  check("Actual related learn/ignore mutation targets and protection across recall, exams and Japanese import");

  await select(studyId);
  await geometry(820,660);
  await js("layoutStudy(true)");
  await js('fontInput.value="22"; fontInput.dispatchEvent(new Event("input",{bubbles:true})); widthInput.value="600"; widthInput.dispatchEvent(new Event("input",{bubbles:true}));');
  assert(await js('folios.active() && fontInput.value==="22"'));
  await js('wordFrom("s3","run").node.scrollIntoView({block:"center"})');
  await delay(130);
  const readerScroll=await js("get('reader').scrollTop");
  await lookup("s3","run");
  assert.equal(await js("get('reader').scrollTop"),readerScroll);
  await shot("17-preview-paper-narrow");
  await geometry(1420,940);
  await js("layoutStudy(false)");
  await js(`(()=>{
    const {node}=wordFrom("s14","well-stocked");
    const reader=get("reader");
    reader.scrollTop += node.getBoundingClientRect().bottom-reader.getBoundingClientRect().bottom+22;
  })()`);
  await delay(120);
  const atBottom=await js("get('reader').scrollTop");
  await lookup("s14","well-stocked");
  assert(await js('!get("peek-dock").hidden && get("peek").hidden'));
  assert.equal(await js("get('reader').scrollTop"),atBottom);
  await shot("18-preview-bottom-fallback");
  await geometry(390,844);
  await click("#inspect-dictionary-search");
  await js('get("dictionary-search-input").value="run";get("dictionary-search-form").requestSubmit()');
  await js('get("dictionary-search-result").querySelectorAll("details").forEach(item=>item.open=true)');
  const mobile=await js(`(()=>{
    const modal=get("dictionary-search"), result=get("dictionary-search-result");
    const box=modal.getBoundingClientRect(), header=modal.querySelector("header,.dictionary-search-header");
    return {width:box.width,overflow:document.documentElement.scrollWidth>innerWidth,scrollable:result.scrollHeight>result.clientHeight,
      canClose:header.getBoundingClientRect().top>=0};
  })()`);
  assert(mobile.width<390&&!mobile.overflow&&mobile.scrollable&&mobile.canClose,JSON.stringify(mobile));
  result.preview.mobile=mobile;
  await shot("19-preview-dictionary-mobile");
  await js('get("dictionary-search").close()');
  await geometry(1420,940);
  await js('get("reader").scrollTop=0');
  await delay(120);
  Object.assign(result.preview,aggregate(await js(measured)));
  const worker=await js(`(async()=>{
    const values=[];
    for(let i=0;i<90;i++){
      const rows=[["s1","issue"],["s2","issue"],["s3","run"],["s4","record"],["s5","found"],["s6","leaves"]];
      const t=performance.now();
      await new Promise(resolve=>{
        const host=get("inspect-content");
        const observer=new MutationObserver(()=>{if(get("lookup-signal")){
          observer.disconnect();resolve();
        }});
        observer.observe(host,{childList:true});showWord(wordFrom(...rows[i%rows.length]));
      });
      values.push(performance.now()-t);
    }
    return values;
  })()`);
  result.preview.winkMs=quantiles(worker);
  await cmd("Network.setCacheDisabled",{cacheDisabled:true});
  const samples = [];
  const trials = 10;
  for (let repeat=0; repeat<trials; repeat++) {
    await cmd("Page.navigate",{url:base+"/index.html?word-analysis=1&trial="+repeat});
    await until(()=>js("new URLSearchParams(location.search).get('trial')===String("+repeat+")").catch(()=>false),"fresh cold document");
    await ready();
    const dom = await navigation();
    await prepare();
    const coldSample=await js(`(async()=>{
      const start=performance.now();
      showWord(wordFrom("s3","run"));
      const sync=performance.now()-start;
      let frame;
      requestAnimationFrame(()=>{frame=performance.now()-start;});
      while(!get("lookup-signal") || frame==null) await new Promise(requestAnimationFrame);
      return {sync,frame,toSignal:performance.now()-start};
    })()`);
    samples.push({dom,...coldSample});
  }
  result.preview.coldReload={nav:quantiles(samples.map(row=>row.dom)),firstLookup:quantiles(samples.map(row=>row.sync)),
    nextFrame:quantiles(samples.map(row=>row.frame)),firstSignal:quantiles(samples.map(row=>row.toSignal))};
  await cmd("Network.setCacheDisabled",{cacheDisabled:false});

  result.preview.longTasksMs=await js("lexLong");
  const publicQueryLeak=requests.filter(url=>/^https?:/.test(url)&&!url.startsWith(base)&&!(previous && url.startsWith(previous))&&
    /zelvarium|raised.the.issue|cold.draft/i.test(decodeURI(url)));
  assert.deepEqual(publicQueryLeak,[]);
  check("Laboratory cold/warm timing, continuous reading and paper mode, bottom dock and 390px independent lookup");

  await until(()=>js("!!navigator.serviceWorker.controller"),"PWA owns integrated build");
  await cmd("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await cmd("Page.navigate",{url:base+"/index.html?view=read"});
  await ready();
  await prepare();
  await lookup("s3","run");
  assert.match(await content("#inspect-content"),/经营/);
  assert.equal(await js("navigator.onLine"),false);
  assert.equal(await js("lookupWorker"),undefined);
  if(stagedCore) {
    await cmd("Page.navigate",{url:pathToFileURL(resolve(stagedCore)).href});
    await ready();
    await prepare();
    await lookup("s3","run");
    assert.match(await content("#inspect-content"),/运行/);
    assert(await js('Boolean(get("inspect-content").querySelector("[data-pronounce]"))'));
    assert.equal(await js("navigator.onLine"),false);
  }
  if(stagedWink) {
    await cmd("Page.navigate",{url:pathToFileURL(resolve(stagedWink)).href+"?word-analysis=1"});
    await ready();
    await prepare();
    await lookup("s3","run");
    await until(()=>js('Boolean(get("lookup-signal"))'),"optional Worker from cold offline HTML");
    assert.equal(await js("navigator.onLine"),false);
  }
  check("PWA cold reopen offline and file:// actual production preview");
  await writeFile(join(out,"browser.json"),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result));
}finally{
  socket?.close();
  await Promise.all(processes.map(stop));
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
