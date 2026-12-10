import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {once} from "node:events";
import {setTimeout as pause} from "node:timers/promises";
import {demo} from "./fixtures.mjs";

const project=fileURLToPath(new URL("./",import.meta.url));
const out=resolve(process.argv[2]||join(project,"dist/audit"));
const screenshots=join(out,"screenshots");
await mkdir(screenshots,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),"judu11-chrome-"));
const chromePath=process.env.CHROME_PATH||(process.platform==="darwin"?
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"chromium");
let chrome,server,socket;
const pending=new Map(), requests=[];
let sequence=0;
async function poll(fn, message) {
  const end=Date.now()+8000;
  while(Date.now()<end) {
    const value=await fn();
    if(value) return value;
    await pause(18);
  }
  throw Error("Timeout: "+message);
}
function cmd(method,params={}) {
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout: "+method));},20000);
    pending.set(id,({result,error})=>{clearTimeout(timer);error?reject(Error(error.message)):resolve(result);});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function js(expression) {
  const result=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
const waitFor=(expression,description=expression)=>poll(()=>js(expression).catch(()=>false),description);
const click=selector=>js("document.querySelector("+JSON.stringify(selector)+").click()");
const press=async key=>{
  await cmd("Input.dispatchKeyEvent",{type:"rawKeyDown",key,code:key,windowsVirtualKeyCode:27});
  await cmd("Input.dispatchKeyEvent",{type:"keyUp",key});
};
const viewport=(width,height)=>cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
const selectCase=id=>js("(()=>{const s=document.querySelector('#case');s.value="+JSON.stringify(id)+";s.dispatchEvent(new Event('change'));})()");
const text=id=>js("document.querySelector("+JSON.stringify(id)+").textContent");
const inert=()=>({latency:0,downloadThroughput:-1,uploadThroughput:-1});
async function shot(name) {
  const image=await cmd("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
  await writeFile(join(screenshots,name+".png"),Buffer.from(image.data,"base64"));
}
async function stop(process) {
  if(!process?.pid||process.exitCode!==null||process.signalCode!==null) return;
  const end=once(process,"exit");
  process.kill();
  await end;
}
const result={checks:[],baseline:{},prototype:{}};
const pass=name=>result.checks.push(name);
const timing=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  return {n:sorted.length,p50:sorted[Math.ceil(sorted.length*.5)-1],p95:sorted[Math.ceil(sorted.length*.95)-1]};
};
try {
  server=spawn(process.env.PYTHON||"python3",[join(project,"preview.py"),"--no-build","--port","0"],{stdio:["ignore","pipe","inherit"]});
  const [port]=await once(server.stdout,"data");
  const base="http://127.0.0.1:"+String(port).trim();
  const route=base+"/research/dictionary-wsd/phase-1-1/dist/index.html";
  chrome=spawn(chromePath,["--headless=new","--remote-debugging-port=0","--disable-background-networking",
    "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
  await once(chrome,"spawn");
  const cdp=await poll(()=>readFile(join(profile,"DevToolsActivePort"),"utf8").then(x=>x.split("\n")[0],()=>null),"Chrome port");
  const tabs=await (await fetch("http://127.0.0.1:"+cdp+"/json/list")).json();
  socket=new WebSocket(tabs.find(x=>x.type==="page").webSocketDebuggerUrl);
  socket.addEventListener("message",event=>{
    const data=JSON.parse(event.data);
    if(data.id) {pending.get(data.id)?.(data);pending.delete(data.id);}
    if(data.method==="Network.requestWillBeSent") requests.push(data.params.request.url);
  });
  await once(socket,"open");
  await cmd("Page.enable");
  await cmd("Runtime.enable");
  await cmd("Network.enable");
  await cmd("Page.addScriptToEvaluateOnNewDocument",{source:`window.studyLong=[];
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
      new PerformanceObserver(x=>studyLong.push(...x.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});
    }`});
  await viewport(1420,930);
  result.browser=(await cmd("Browser.getVersion")).product;
  result.runtime={platform:process.platform,arch:process.arch,node:process.version};
  const rows=demo.slice(0,7);
  await cmd("Page.navigate",{url:base+"/?view=read"});
  await waitFor('typeof articleReview!=="undefined"&&!!get("reader")?.offsetHeight',"baseline reader");
  await waitFor('performance.getEntriesByType("navigation")[0]?.domInteractive>0');
  result.baseline.coldDomInteractiveMs=await js('performance.getEntriesByType("navigation")[0].domInteractive');
  await js(`(()=>{
    const rows=${JSON.stringify(rows)}, id="article_wsd_phase11";
    const pack=decodePaperPack({format:"judu-reading",version:2,paper:{id,title:"词典对照 · 原创测试句",language:"en"},
      sections:[{type:"reading",sentences:rows.map((row,i)=>({id:"s"+(i+1),paragraph:i+1,text:row.source})),questions:[]}]});
    storedPapers.set(id,pack);catalogue=paperCatalogue();openMaterial(id+":reading");
    readerSettings.autoPronounce=false;
    window.studyBaseline=rows.map((row,i)=>{const sid="s"+(i+1),sentence=bySentence.get(sid);
      const k=sentence.words.findIndex(word=>word.char===row.spans[0][0]);
      return [wordTarget(sentence,k),bySentencePosition.get(sid+":"+k)];});
  })()`);
  result.baseline.firstBaseLookupMs=await js('(()=>{const t=performance.now();showLookup(...studyBaseline[0]);return performance.now()-t;})()');
  const legacy=await js(`(async()=>{const samples=[];
    for(let n=0;n<126;n++){const [target,anchor]=studyBaseline[n%studyBaseline.length];const t=performance.now();
      showLookup(target,anchor);const ms=performance.now()-t;await new Promise(requestAnimationFrame);
      samples.push({ms,frameMs:performance.now()-t});}
    return samples;})()`);
  result.baseline.logic=timing(legacy.map(row=>row.ms));
  result.baseline.frame=timing(legacy.map(row=>row.frameMs));
  await js("showLookup(...studyBaseline[0])");
  await shot("01-baseline-peek");
  await js("closePeek(true,true)");
  await shot("02-baseline-inspector");
  await js('get("inspect-dictionary-search").click();get("dictionary-search-input").value="issue";get("dictionary-search-form").requestSubmit()');
  await waitFor('get("dictionary-search-result").textContent.includes("issue")');
  await shot("03-baseline-dictionary");
  result.baseline.longTaskMs=await js("studyLong");
  pass("Actual v0.14.8 reader, popup, right panel and dictionary on the same original fixtures");

  requests.length=0;
  await cmd("Network.setCacheDisabled",{cacheDisabled:true});
  await cmd("Page.navigate",{url:route});
  await waitFor("!!window.dictionaryStudy");
  result.prototype.coldDomInteractiveMs=await js('performance.getEntriesByType("navigation")[0].domInteractive');
  await click(".case-target");
  const first=await js("dictionaryStudy.lookups.at(-1)");
  result.prototype.firstBaseLookupMs=first.ms;
  assert.match(await text("#detail"),/常用词义/);
  assert.equal(await js('dictionaryStudy.sent'),0);
  assert(await js('!document.querySelector("#peek").hidden'));
  await shot("04-candidate-peek");
  await click("#context-toggle");
  await waitFor('dictionaryStudy.runtime==="ready"');
  result.prototype.firstWinkWallMs=await js("dictionaryStudy.worker.at(-1).ms");
  assert.match(await text("#detail"),/可能为名词/);
  await shot("05-candidate-inspector");
  await selectCase("demo-2");
  await click(".case-target");
  await waitFor('document.querySelector("#detail .gram")?.textContent.includes("可能为动词")');
  await shot("06-issue-verb");
  await selectCase("demo-3");
  await click(".case-target");
  await waitFor("dictionaryStudy.worker.at(-1)?.id===dictionaryStudy.lookups.at(-1)?.id");
  const one=await js("dictionaryStudy.last");
  await click(".case-target:last-of-type");
  await waitFor("dictionaryStudy.worker.at(-1)?.id===dictionaryStudy.lookups.at(-1)?.id");
  const two=await js("dictionaryStudy.last");
  assert.notEqual(one.occurrence,two.occurrence);
  assert.equal(one.cardKey,two.cardKey);
  await shot("07-same-sentence-record");
  await js('document.querySelector(".case-target").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  assert(await js('document.querySelector(".case-target").classList.contains("taped") && !document.querySelector(".case-target:last-of-type").classList.contains("taped")'));
  await js('document.querySelector(".case-target").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  assert.equal(await js('document.querySelector(".case-target").classList.contains("taped")'),false);
  pass("Same sentence and spelling resolve to two occurrence keys, while the preview card key is shared");

  for(const [id,name,expected] of [["demo-4","08-leaves",/leaf[\s\S]*leave/],["demo-5","09-crane",/起重机[\s\S]*鹤/],["demo-6","10-draft",/初稿[\s\S]*草图[\s\S]*穿堂风/],["demo-7","11-found",/found[\s\S]*find/]]) {
    await selectCase(id);
    await click(".case-target");
    await waitFor("dictionaryStudy.worker.at(-1)?.id===dictionaryStudy.lookups.at(-1)?.id");
    assert.match(await text("#detail"),expected);
    assert.equal(await js("document.querySelectorAll('.verified-demo').length"),0);
    await shot(name);
  }
  await selectCase("demo-9");
  await click(".case-target");
  await click("#open-dictionary");
  assert(await js('document.querySelector("dialog").open && document.activeElement.id==="query"'));
  assert.doesNotMatch(await text("#dictionary-detail"),/Wink|示例导入资料/);
  assert.match(await text("#dictionary-detail"),/经营；管理/);
  await shot("12-standalone-run");
  await press("Escape");
  await waitFor('!document.querySelector("dialog").open && document.activeElement.id==="open-dictionary"');
  await click('[data-variant="index"]');
  assert(await js('new URL(location.href).searchParams.get("variant")==="index"'));
  await shot("13-pos-index");
  await click('[data-variant="learning"]');
  pass("Standalone shared entry renderer, contextual isolation, autofocus, Escape, focus return and variant switch");

  await selectCase("demo-10");
  const readingBefore=await js('document.querySelector("#paper-scroll").scrollTop');
  await click(".case-target");
  assert(await js('document.querySelector("#peek-dock").classList.contains("active") && document.querySelector("#peek").hidden'));
  assert.equal(await js('document.querySelector("#paper-scroll").scrollTop'),readingBefore);
  await shot("14-bottom-dock");
  await selectCase("demo-13");
  await click(".case-target");
  assert.match(await text("#detail"),/已核对状态演示/);
  const workerBefore=await js("dictionaryStudy.sent");
  await selectCase("demo-11");
  assert(await js('!document.querySelector(".word") && document.querySelector("#open-dictionary").disabled'));
  await click("#open-dictionary");
  assert.equal(await js('document.querySelector("dialog").open'),false);
  await selectCase("demo-12");
  assert(await js('!document.querySelector(".word") && !document.querySelector(".verified-demo")'));
  await selectCase("demo-14");
  await click(".word");
  assert.match(await text("#detail"),/不是英语/);
  assert.equal(await js("dictionaryStudy.sent"),workerBefore);
  pass("Bottom dock, stable paper scroll, synthetic reviewed source gated, protected surfaces and language fallback");

  await selectCase("demo-3");
  await js(`(()=>{const words=[...document.querySelectorAll(".case-target")];for(let i=0;i<30;i++)words[i%2].click();})()`);
  await waitFor("dictionaryStudy.worker.at(-1)?.id===dictionaryStudy.lookups.at(-1)?.id");
  result.prototype.rapidIgnored=await js("dictionaryStudy.ignored");
  assert(result.prototype.rapidIgnored>=25);
  assert.equal(await js("dictionaryStudy.worker.slice(-30).filter(row=>row.applied).length"),1);
  const warm=await js(`(async()=>{
    const ids=["demo-1","demo-2","demo-3","demo-4","demo-5","demo-6","demo-7","demo-9"];
    const state=window.dictionaryStudy;
    for(let i=0;i<128;i++){
      if(i%2===0) {const s=document.querySelector("#case");s.value=ids[(i/2)%ids.length];s.dispatchEvent(new Event("change"));}
      const choices=[...document.querySelectorAll(".case-target")];
      choices[i%choices.length].click();
      const sample=state.lookups.at(-1);
      while(state.worker.at(-1)?.id!==sample.id) await new Promise(requestAnimationFrame);
      while(sample.frameMs==null) await new Promise(requestAnimationFrame);
    }
    return {lookups:state.lookups.slice(-128),worker:state.worker.slice(-128)};
  })()`);
  result.prototype.logic=timing(warm.lookups.map(row=>row.ms));
  result.prototype.frame=timing(warm.lookups.map(row=>row.frameMs));
  result.prototype.winkWall=timing(warm.worker.map(row=>row.ms));
  result.prototype.longTaskMs=await js("studyLong");
  await cmd("Network.emulateNetworkConditions",{offline:true,...inert()});
  await selectCase("demo-4");
  await click(".case-target");
  await waitFor("dictionaryStudy.worker.at(-1)?.id===dictionaryStudy.lookups.at(-1)?.id");
  assert.equal(await js("navigator.onLine"),false);
  assert.equal(await js("dictionaryStudy.worker.at(-1).aligned"),true);
  await cmd("Network.emulateNetworkConditions",{offline:false,...inert()});
  pass("128 timed lookups on several cases, rapid latest-only Worker switch and warmed offline lookup");
  const outside=requests.filter(url=>/^https?:/.test(url)&&!url.startsWith(base+"/"));
  assert.deepEqual(outside,[]);
  result.prototype.nonLoopbackRequests=outside.length;
  await cmd("Page.navigate",{url:route+"?no-worker=1"});
  await waitFor("!!window.dictionaryStudy");
  await click(".case-target");
  await click("#context-toggle");
  await waitFor('dictionaryStudy.runtime==="fallback"');
  assert.match(await text("#detail"),/词位信号不可用/);
  assert.match(await text("#detail"),/问题；议题/);
  pass("Cold no-Worker fallback retains the immediate dictionary");

  await viewport(390,844);
  await cmd("Page.navigate",{url:route+"?case=demo-9"});
  await waitFor("!!window.dictionaryStudy");
  await click(".case-target");
  await click("#open-dictionary");
  await js('document.querySelectorAll("#dictionary-detail details").forEach(details=>details.open=true)');
  const mobile=await js(`(()=>{
    const dialog=document.querySelector("dialog").getBoundingClientRect(), panel=document.querySelector("#dictionary-detail");
    return {width:dialog.width,viewport:innerWidth,scroller:panel.scrollHeight>panel.clientHeight,
      noHorizontalOverflow:document.documentElement.scrollWidth<=innerWidth};
  })()`);
  assert(mobile.width<mobile.viewport&&mobile.scroller&&mobile.noHorizontalOverflow,JSON.stringify(mobile));
  await js('document.querySelector("#dictionary-detail").scrollTop=120');
  assert(await js('document.querySelector("#dictionary-detail").scrollTop>0'));
  assert(await js('document.querySelector("#close-dictionary").getBoundingClientRect().top>0'));
  await shot("15-mobile-dictionary");
  result.prototype.mobileGeometry=mobile;
  pass("390px standalone reader, internal scrolling, visible close action and no horizontal overflow");

  await viewport(1420,930);
  await cmd("Network.emulateNetworkConditions",{offline:true,...inert()});
  await cmd("Page.navigate",{url:pathToFileURL(join(project,"dist/offline.html")).href});
  await waitFor("!!window.dictionaryStudy");
  await click(".case-target");
  await click("#context-toggle");
  await waitFor('dictionaryStudy.runtime==="ready"');
  assert.match(await text("#detail"),/Wink 候选/);
  assert.equal(await js("navigator.onLine"),false);
  pass("Chrome file:// single HTML, built-in glossary and a cold Blob Worker with network offline");
  await writeFile(join(out,"browser.json"),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result));
} finally {
  socket?.close();
  await Promise.all([stop(chrome),stop(server)]);
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
