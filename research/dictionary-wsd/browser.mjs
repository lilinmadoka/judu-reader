import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../../",import.meta.url));
const profile = await mkdtemp(join(tmpdir(),"judu-smoke-"));
const chromePath = process.env.CHROME_PATH || (process.platform === "darwin" ?
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "chromium");
let server,chrome,socket;
const calls = new Map();
let nextId = 0;

function command(method,params={}) {
  const id = ++nextId;
  return new Promise((resolve,reject)=>{
    const timeout = setTimeout(()=>{
      calls.delete(id);
      reject(new Error("Timed out: "+method));
    },10000);
    calls.set(id,({error,result})=>{
      clearTimeout(timeout);
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
    socket.send(JSON.stringify({id,method,params}));
  });
}

async function evaluate(expression) {
  const {exceptionDetails,result} = await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

async function stop(process) {
  if (!process || process.exitCode !== null || process.signalCode !== null || !process.pid) return;
  const done = once(process,"exit");
  process.kill();
  await done;
}

const work=resolve(process.argv[2]||".");
const screenDir=join(work,"screenshots");
await mkdir(screenDir,{recursive:true});
async function until(test,description,timeout=12000){
  const end=Date.now()+timeout;
  while(Date.now()<end){const value=await test();if(value)return value;await delay(45);}
  throw Error("Timeout: "+description);
}
async function shot(name){
  const data=await command("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
  await writeFile(join(screenDir,name),Buffer.from(data.data,"base64"));
}
try{
  server=spawn(process.env.PYTHON||"python3",["-u","research/dictionary-wsd/serve.py",work],{cwd:root,stdio:["ignore","pipe","inherit"]});
  const [line]=await Promise.race([once(server.stdout,"data"),once(server,"exit").then(()=>{throw Error("Loopback server exited");})]);
  const base="http://127.0.0.1:"+String(line).trim();
  chrome=spawn(chromePath,["--headless=new","--remote-debugging-port=0","--disable-background-networking",
    "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
  await once(chrome,"spawn");
  const port=await until(()=>readFile(join(profile,"DevToolsActivePort"),"utf8").then(x=>x.split("\n")[0],()=>null),"browser port");
  const targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  const events=[];
  socket=new WebSocket(targets.find(x=>x.type==="page").webSocketDebuggerUrl);
  socket.addEventListener("message",({data})=>{
    const ping=JSON.parse(data);
    if(ping.id){calls.get(ping.id)?.(ping);calls.delete(ping.id);}
    if(ping.method==="Network.requestWillBeSent") events.push(ping.params.request.url);
  });
  await once(socket,"open");
  await command("Page.enable"); await command("Runtime.enable"); await command("Network.enable");
  await command("Emulation.setDeviceMetricsOverride",{width:1480,height:960,deviceScaleFactor:1,mobile:false});
  await command("Page.addScriptToEvaluateOnNewDocument",{source:"window.initialLongTasks=[];if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(e=>initialLongTasks.push(...e.getEntries().map(x=>x.duration))).observe({type:'longtask',buffered:true})"});
  await command("Page.navigate",{url:base+"/?view=read"});
  await until(()=>evaluate('typeof articleReview!=="undefined" && Boolean(get("reader")?.offsetHeight)'),"original reader");
  const coldApp=await evaluate('performance.getEntriesByType("navigation")[0].domInteractive');
  const demo=JSON.parse(await readFile(join(work,"browser-assets/demo.json"),"utf8"));
  const firstCase=demo[0];
  await evaluate(`(() => {const seed=${JSON.stringify(demo.slice(0,5))};
    const id='article_wsd_experiment';const pack=decodePaperPack({format:'judu-reading',version:2,paper:{id,title:'语境义实验 · 原创测试句',language:'en'},
      sections:[{type:'reading',sentences:seed.map((row,i)=>({id:'s'+(i+1),paragraph:i+1,text:row.sentence})),questions:[]}]});
    if(!pack) throw Error('Demo fixture invalid');storedPapers.set(id,pack);catalogue=paperCatalogue();openMaterial(id+':reading');
    readerSettings.autoPronounce=false;readerSettings.reviewPronounce=false;
    window.wsdExperimentTargets=seed.map((row,i)=>{const sid='s'+(i+1);const s=bySentence.get(sid);
      const no=s.words.findIndex(word=>word.char===row.spans[0][0]);return {target:wordTarget(s,no),nod:bySentencePosition.get(sid+':'+no)};});
  })()`);
  const latency=await evaluate("(async()=>{const results=[];for(let i=0;i<50;i++){const x=wsdExperimentTargets[i%wsdExperimentTargets.length];const t=performance.now();showLookup(x.target,x.nod);const after=performance.now();await new Promise(requestAnimationFrame);results.push({logicMs:after-t,frameMs:performance.now()-t});}return results;})()");
  await evaluate('showLookup(wsdExperimentTargets[0].target,wsdExperimentTargets[0].nod)');
  assert.match(await evaluate('get("inspect-content").textContent'),/常用义项/);
  await shot("01-current-peek.png");
  await evaluate('closePeek(true,true)');
  await shot("02-current-inspector.png");
  await evaluate('get("inspect-dictionary-search").click();get("dictionary-search-input").value="issue";get("dictionary-search-form").requestSubmit()');
  await until(()=>evaluate('get("dictionary-search-result").textContent.toLowerCase().includes("issue")'),"standalone dictionary");
  await shot("03-current-standalone.png");
  const appLongTasks=await evaluate("initialLongTasks");
  events.length=0;
  await command("Page.navigate",{url:base+"/research/dictionary-wsd/compare.html"});
  await until(()=>evaluate("window.wsdAudit?.applied?.length===1"),"browser Wink");
  const initialBrowser=await evaluate("wsdAudit.signals[0]");
  assert.equal(initialBrowser.caseId,firstCase.id);
  const select=id=>"const s=document.querySelector('#case');s.value="+JSON.stringify(id)+";s.dispatchEvent(new Event('change'));";
  for (const item of demo.slice(1)) {
    const count=await evaluate("wsdAudit.signals.length");
    await evaluate("(()=>{"+select(item.id)+"})()");
    await until(()=>evaluate("wsdAudit.signals.length>"+count),"browser Wink warm");
  }
  await evaluate("(()=>{"+select(firstCase.id)+"})();document.querySelector('#model').click()");
  await until(()=>evaluate('wsdAudit.signals.some(x=>x.kind==="model")'),"browser model cold",25000);
  await shot("04-research-comparison.png");
  const cold=await evaluate('wsdAudit.signals.find(x=>x.kind==="model")');
  const connection={latency:0,downloadThroughput:-1,uploadThroughput:-1};
  assert.ok(cold.data, cold.error || "WASM cold inference must return data");
  assert.equal(cold.data.backend, "wasm");
  await command("Network.emulateNetworkConditions",{offline:true,...connection});
  for(const id of [firstCase.id,"issue-4","crane-4","leaves-4","record-1","figure-out-1","draft-4",firstCase.id]){
    const count=await evaluate('wsdAudit.signals.filter(x=>x.kind==="model").length');
    await evaluate("(()=>{"+select(id)+"})();document.querySelector('#model').click()");
    const response=await until(()=>evaluate('wsdAudit.signals.filter(x=>x.kind==="model")['+count+']'),"already-loaded model offline");
    assert.equal(response.caseId, id);
    assert.ok(response.data?.scores?.length, response.error || "WASM offline inference must return scores");
  }
  assert.equal(await evaluate("navigator.onLine"),false);
  await command("Network.emulateNetworkConditions",{offline:false,...connection});
  const ignored=await evaluate("wsdAudit.ignored");
  await evaluate("(()=>{"+select("crane-4")+"})();document.querySelector('#model').click();(()=>{"+select("issue-4")+"})()");
  await until(()=>evaluate('wsdAudit.applied.at(-1)?.caseId==="issue-4"&&wsdAudit.applied.at(-1)?.kind==="pos"&&wsdAudit.ignored>'+ignored),"latest lookup wins");
  const browser=await command("Browser.getVersion");
  const evidence=await evaluate("wsdAudit");
  const workerAppLongTasksMs=await evaluate("initialLongTasks");
  const heap=await command("Runtime.getHeapUsage");
  const declaredWebGPU=await evaluate("Boolean(navigator.gpu)");
  await command("Page.navigate",{url:base+"/research/dictionary-wsd/compare.html?missing-model=1"});
  await until(()=>evaluate("window.wsdAudit?.applied?.length===1"),"cold model unavailable, Wink still active");
  await evaluate("document.querySelector('#model').click()");
  await until(()=>evaluate('wsdAudit.signals.some(x=>x.kind==="model"&&x.error)'),"expected failed local model load");
  const coldModelUnavailableFallback=await evaluate(
    'document.querySelector("#dictionary li").textContent.includes("议题") && document.querySelector("#position").textContent.includes("词位对齐")');
  assert.equal(coldModelUnavailableFallback,true);
  const outside=events.filter(url=>/^https?:/.test(url)&&!url.startsWith(base+"/"));
  assert.deepEqual(outside,[]);
  const artifact={browser:browser.product,coldAppDomInteractiveMs:coldApp,
    appLongTasksMs:appLongTasks,lookup:latency, initialBrowser,evidence, requestsOutsideLoopback:outside,
    workerAppLongTasksMs,declaredWebGPU,mainRendererUsedHeapBytes:heap.usedSize,
    coldModelUnavailableFallback, staleResponsesInFastSwitch:evidence.ignored-ignored};
  await writeFile(join(work,"browser-results.json"),JSON.stringify(artifact,null,2)+"\n");
  console.log(JSON.stringify({browser:artifact.browser, initialBrowser,coldModel:{data:!!cold.data,error:cold.error},
    modelSamples:evidence.signals.filter(x=>x.kind==="model").length,ignored:evidence.ignored,shots:4}));
}finally{
  socket?.close();
  await Promise.all([stop(chrome),stop(server)]);
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
