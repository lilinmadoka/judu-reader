import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath,pathToFileURL} from "node:url";

const root = fileURLToPath(new URL("..",import.meta.url));
const profile = await mkdtemp(join(tmpdir(),"judu-smoke-"));
const chromePath = process.env.CHROME_PATH || (process.platform === "darwin" ?
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "chromium");
const appFile = process.argv[2];
let server,chrome,socket;
const errors = [];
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
  const {exceptionDetails,result} = await command("Runtime.evaluate",{expression,returnByValue:true});
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

async function ready() {
  for (let attempt=0;attempt<120;attempt++) {
    if (await evaluate(`typeof articleReview!=="undefined" && !!material && !get("home").hidden`)) return;
    await delay(100);
  }
  throw new Error("The reader did not open the home page. "+errors.join(" "));
}

async function stop(process) {
  if (!process || process.exitCode !== null || process.signalCode !== null || !process.pid) return;
  const done = once(process,"exit");
  process.kill();
  await done;
}

try {
  let url;
  if (appFile) url = pathToFileURL(appFile).href;
  else {
    server = spawn(process.env.PYTHON || "python3",["-u","-c",
      "from tools.serve_preview import JuDuServer,JuDuHandler\nwith JuDuServer(('127.0.0.1',0),JuDuHandler) as server:\n print(server.server_port,flush=True)\n server.serve_forever()"],
      {cwd:root,stdio:["ignore","pipe","inherit"]});
    const [port] = await Promise.race([once(server.stdout,"data"),once(server,"exit").then(([code])=>{
      throw new Error("Local test server exited with code "+code);
    })]);
    url = "http://127.0.0.1:"+String(port).trim()+"/index.html";
  }
  chrome = spawn(chromePath,["--headless=new","--remote-debugging-port=0","--remote-debugging-address=127.0.0.1",
    "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
  await once(chrome,"spawn");
  const portFile = join(profile,"DevToolsActivePort");
  let debuggerPort;
  for (let attempt=0;attempt<100 && !debuggerPort;attempt++) {
    try { debuggerPort = (await readFile(portFile,"utf8")).split("\n")[0]; }
    catch (error) { if (error.code !== "ENOENT") throw error; await delay(60); }
  }
  assert.ok(debuggerPort,"Chrome DevTools did not start");
  const {webSocketDebuggerUrl} = (await (await fetch("http://127.0.0.1:"+debuggerPort+"/json/list")).json())
    .find((target)=>target.type==="page");
  socket = new WebSocket(webSocketDebuggerUrl);
  socket.addEventListener("message",({data})=>{
    const packet = JSON.parse(data);
    if (packet.id) { calls.get(packet.id)?.(packet); calls.delete(packet.id); }
    if (packet.method === "Runtime.exceptionThrown") errors.push(packet.params.exceptionDetails.exception?.description);
  });
  await once(socket,"open");
  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.addScriptToEvaluateOnNewDocument",{source:`(() => {
    const realFetch = window.fetch.bind(window);
    window.fetch = (url, ...options) => url === "https://api.github.com/repos/lilinmadoka/judu-reader/releases/latest" ?
      new Promise(resolve => {
        window.publishTestUpdate = tag_name => resolve({ok:true,json:async () => ({tag_name})});
      }) : realFetch(url, ...options);
  })()`});
  await command("Page.navigate",{url});
  await ready();

  const updateButton = 'get("desktop-update-toggle")';
  const redDot = `getComputedStyle(${updateButton}.querySelector(".study-brand-icon"), "::after").content`;
  assert.equal(await evaluate(redDot),"none");
  assert.match(await evaluate('get("desktop-logo-current").textContent'),/^v\d+\.\d+\.\d+$/);
  assert.equal(await evaluate('get("desktop-logo-latest").textContent'),"尚未检查");
  await evaluate('renderJuDuDesktopUpdate({phase:"ready",current:"0.8.9",next:"0.8.10"})');
  assert.notEqual(await evaluate(redDot),"none");
  assert.equal(await evaluate('get("desktop-logo-current").textContent'),"v0.8.9");
  assert.equal(await evaluate('get("desktop-logo-latest").textContent'),"v0.8.10");
  const logoPoint = await evaluate(`(() => {
    const rect = ${updateButton}.getBoundingClientRect();
    return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  })()`);
  await command("Input.dispatchMouseEvent",{type:"mouseMoved",...logoPoint});
  await delay(300);
  assert.equal(await evaluate('getComputedStyle(get("desktop-logo-tooltip")).visibility'),"visible");
  await evaluate(`${updateButton}.click()`);
  assert.equal(await evaluate('get("desktop-update-dialog").open'),true);
  assert.match(await evaluate('get("desktop-update-version").textContent'),/v0\.8\.9.*v0\.8\.10/);
  await evaluate('get("desktop-update-dialog").close()');
  await evaluate('renderJuDuDesktopUpdate({phase:"installed",current:"0.8.10"})');
  assert.equal(await evaluate(redDot),"none");
  await evaluate('publishTestUpdate("windows-program-v0.8.11")');
  assert.notEqual(await evaluate(redDot),"none");
  assert.equal(await evaluate('get("desktop-logo-latest").textContent'),"v0.8.11");
  await evaluate('renderJuDuDesktopUpdate({phase:"current",current:"0.8.11"})');
  assert.equal(await evaluate(redDot),"none");

  for (const width of [390,320]) {
    await command("Emulation.setDeviceMetricsOverride",{width,height:720,deviceScaleFactor:1,mobile:false});
    const layout = await evaluate(`(() => {
      const settings = get("reader-settings-toggle").getBoundingClientRect();
      const logo = ${updateButton}.getBoundingClientRect();
      return {
        fits:logo.right < settings.left && settings.right <= innerWidth,
        hit:document.elementFromPoint(settings.left+settings.width/2,settings.top+settings.height/2)?.closest("button")?.id
      };
    })()`);
    assert.deepEqual(layout,{fits:true,hit:"reader-settings-toggle"},"Navigation must fit at "+width+"px");
  }
  await command("Emulation.clearDeviceMetricsOverride");
  await evaluate(`(() => {
    openMaterial(sampleId);
    readerSettings.reviewRange="all";
    readerSettings.recallSeconds=60;readerSettings.meaningSeconds=60;readerSettings.reviewPronounce=false;
    const line=bySentence.get("s1");
    const target=line.words.map((_,i)=>wordTarget(line,i)).find((item)=>reviewMeaning(item));
    if (!target) throw new Error("Test passage has no reviewable word");
    toggleMark(target);
    gradeRecall(target.cardKey,"remembered",new Date(Date.now()-86400000*12));
    dueDates.set(target.cardKey,Date.now()-1000);
    rememberReadingWord(bySentencePosition.get("s1:1"),true);
    showPage("home");
  })()`);
  assert.equal(await evaluate('get("study-resume").querySelector("progress").value'),2);
  assert.ok(await evaluate("summarizeStudyDay(studyLog.days.get(reviewDay())).words>0"));
  assert.match(await evaluate('get("study-recommendation").textContent'),/1 张到期/);
  await evaluate('get("study-recommendation").querySelector("[data-study-review]").click()');
  assert.equal(await evaluate('get("article-review").dataset.phase'),"answer");
  await evaluate('get("article-review").querySelector("[data-answer-choice=forgot]").click()');
  assert.equal(await evaluate("studyVocabularyActivity(studyLog.days.get(reviewDay()),()=>null).learned"),1);
  await evaluate('get("review-undo").click()');
  assert.equal(await evaluate("studyVocabularyActivity(studyLog.days.get(reviewDay()),()=>null).learned"),0);
  await evaluate(`(() => {
    showPage("home");
    const backup=JSON.parse(JSON.stringify(backupSnapshot()));
    restoreReadingBackup(backup);
    restoreReadingBackup(backup);
  })()`);
  await command("Page.reload",{ignoreCache:false});
  await ready();
  assert.equal(await evaluate("marks.size"),1);
  assert.equal(await evaluate('get("study-resume").querySelector("progress").value'),2);
  assert.equal(await evaluate('get("study-daily-metrics").querySelector("[data-daily-kind=mark] dd strong").textContent'),"1");
  if (!appFile) {
    const appVersion=await evaluate('document.querySelector(\'meta[name="judu-version"]\').content');
    const workerDeadline=Date.now()+10000;
    while (!(await evaluate("Boolean(navigator.serviceWorker.controller)")) && Date.now()<workerDeadline) await delay(100);
    assert.equal(await evaluate("Boolean(navigator.serviceWorker.controller)"),true,"Pages worker must claim the reader");
    await command("Network.enable");
    const connection={latency:0,downloadThroughput:-1,uploadThroughput:-1};
    await command("Network.emulateNetworkConditions",{offline:true,...connection});
    try {
      await command("Page.reload",{ignoreCache:false});
      await ready();
      assert.equal(await evaluate("navigator.onLine"),false);
      assert.equal(await evaluate("marks.size"),1,"offline reload must keep the study state");
      assert.equal(await evaluate('document.querySelector(\'meta[name="judu-version"]\').content'),appVersion);
    } finally {
      await command("Network.emulateNetworkConditions",{offline:false,...connection});
    }
  }
  await evaluate(`(() => {
    get("library-tab").click();
    const transfer = new DataTransfer();
    const fixture = {format:"judu-reading",version:2,paper:{id:"article_import_smoke",title:"Import smoke",language:"en"},
      sections:[{type:"reading",sentences:[{id:"s1",paragraph:1,text:"A short sample."}],questions:[]}]};
    transfer.items.add(new File([JSON.stringify(fixture)],"valid.json",{type:"application/json"}));
    transfer.items.add(new File(["{"],"broken.json",{type:"application/json"}));
    get("import-dropzone").dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));
  })()`);
  for (let attempt=0;attempt<100 && await evaluate("importingFiles");attempt++) await delay(40);
  assert.equal(await evaluate('get("import-feedback").dataset.outcome'),"partial");
  assert.match(await evaluate('get("import-result-details").textContent'),/broken\.json/);
  assert.equal(await evaluate('get("book-import-preview").open'),false);
  assert.equal(await evaluate('getMaterial("article_import_smoke:reading").exam'),"Import smoke");
  await evaluate('showPage("vocabulary"); get("vocab-dictionary").click()');
  assert.equal(await evaluate('get("dictionary-search").open'),true);
  await evaluate(`get("dictionary-search-input").value = "worked!";
    get("dictionary-search-form").requestSubmit()`);
  assert.equal(await evaluate('get("dictionary-search-status").textContent'),"找到词条。");
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/work/);
  await evaluate(`get("dictionary-search-input").value = "accomodate";
    get("dictionary-search-form").requestSubmit()`);
  assert.equal(await evaluate('get("dictionary-search-result").querySelector("[data-dictionary-term=accommodate]")?.textContent'),"accommodate");
  await evaluate('get("dictionary-search-result").querySelector("[data-dictionary-term=accommodate]").click()');
  assert.equal(await evaluate('get("dictionary-search-status").textContent'),"找到词条。");
  await evaluate('get("dictionary-search").close()');
  await evaluate(`(() => {
    const fixture = (id,text) => decodePaperPack({format:"judu-reading",version:2,
      paper:{id,title:id,language:"en"},sections:[{type:"reading",sentences:[{id:"s1",paragraph:1,text}],questions:[]}]});
    for (const [id,text] of [
      ["article_priority_first","A hedgehog watched the road."],
      ["article_priority_second","A volcano erupted near qxzvskw."],
      ["article_priority_repeat","A clever hedgehog hid."],
      ["article_priority_variant","Two hedgehogs went home."],
      ["article_priority_fourth","I saw a hedgehog yesterday."],
    ]) storedPapers.set(id,fixture(id,text));
    marks.clear();
    reviewMemory.clear();
    ratings.clear();
    dueDates.clear();
    catalogue = paperCatalogue();
    readerSettings.reviewRange = "all";
    readerSettings.recallSeconds = readerSettings.meaningSeconds = 60;
    readerSettings.order = "shuffle";
    readerSettings.reviewPronounce = false;
    readerSettings.autoPronounce = false;
    for (const [id,index] of [["first",1],["second",1],["repeat",2]]) {
      openMaterial("article_priority_"+id+":reading");
      toggleMark(wordTarget(bySentence.get("s1"),index));
    }
    openMaterial("article_priority_second:reading");
    showLookup(wordTarget(bySentence.get("s1"),4));
    get("inspect-content").querySelector("[data-lookup-search]").click();
  })()`);
  assert.equal(await evaluate('get("dictionary-search-input").value'),"qxzvskw");
  const fallback = await evaluate('get("dictionary-search-result").querySelector("a").href');
  assert.equal(new URL(fallback).searchParams.get("search"),"qxzvskw");
  await evaluate('get("dictionary-search").close(); showPage("home")');
  assert.match(await evaluate('get("study-recommendation").querySelector("[data-study-priority]").textContent'),/2 张/);
  await evaluate('get("study-recommendation").querySelector("[data-study-priority]").click()');
  assert.equal(await evaluate('get("article-review-title").textContent'),"全局优先复习");
  assert.equal(await evaluate('material.id'),"article_priority_first:reading");
  assert.equal(await evaluate('get("reader").querySelector(".article-review-highlight").textContent'),"hedgehog");
  assert.match(await evaluate('get("priority-review-source").textContent'),/[34] 篇出现/);
  const answer = (choice) => evaluate('get("inspector").querySelector("[data-answer-choice='+choice+']").click()');
  await answer("remember");
  await answer("correct");
  assert.equal(await evaluate('material.id'),"article_priority_second:reading");
  assert.equal(await evaluate('get("reader").querySelector(".article-review-highlight").textContent'),"volcano");
  assert.equal(await evaluate('readerArticleId'),"article_priority_second:reading");
  await evaluate('get("review-undo").click()');
  assert.equal(await evaluate('material.id'),"article_priority_first:reading");
  assert.equal(await evaluate('reviewActivity.has(material.id)'),false);
  for (const step of ["remember","correct","remember","correct"]) await answer(step);
  assert.equal(await evaluate('get("article-review").dataset.phase'),"complete");
  assert.match(await evaluate('get("article-review-body").textContent'),/已通过 2 张/);
  assert.equal(await evaluate('reviewActivity.get("article_priority_first:reading").full'),false);
  await evaluate('get("article-review-body").querySelector("[data-article-review-action=exit]").click()');
  assert.equal(await evaluate('material.id'),"article_priority_second:reading");
  await evaluate(`(() => {
    window.testRestoreNow = Date.now;
    window.testClockNow = Date.now();
    Date.now = () => window.testClockNow;
    readerSettings.idleEnabled = true;
    readerSettings.idleMinutes = 1;
    readerClock.setRunning(true);
    get("inspect-dictionary-search").click();
    window.testClockNow += 61_000;
    readerClock.sync();
  })()`);
  assert.equal(await evaluate('get("idle-dialog").open'),false,"A native dialog already owns focus");
  assert.equal(await evaluate('studyClock.update(Date.now(),true).phase'),"confirm");
  await evaluate('get("dictionary-search").close(); readerClock.sync()');
  assert.equal(await evaluate('get("idle-dialog").open'),true);
  assert.equal(await evaluate('document.activeElement.id'),"idle-continue");
  assert.match(await evaluate('get("idle-description").textContent'),/1 分钟/);
  assert.equal(await evaluate('get("idle-dialog").querySelector(".relax-stage").getAttribute("aria-hidden")'),"true");
  assert.match(await evaluate('getComputedStyle(get("idle-dialog").querySelector(".idle-glass")).backgroundImage'),/prototype-glass-frost|data:image\/webp/);
  async function waitForScene(name) {
    const current = 'get("relax-panorama").lastElementChild?.dataset.scene';
    for (let i=0;i<60 && (await evaluate(current))!==name;i++) await delay(40);
    assert.equal(await evaluate(current),name);
    assert.ok(await evaluate('get("relax-panorama").lastElementChild?.naturalWidth>0'));
  }
  await waitForScene("courtyard");
  const viewMotion = 'get("idle-dialog").dataset.viewMotion';
  for (let i=0;i<60 && (await evaluate(viewMotion))==="off";i++) await delay(40);
  assert.match(await evaluate(viewMotion),/^(depth|flat)$/);
  await evaluate('get("relax-motion-toggle").click()');
  assert.equal(await evaluate(viewMotion),"off");
  assert.equal(await evaluate('get("idle-dialog").dataset.rain'),"off");
  await evaluate('get("relax-motion-toggle").click()');
  assert.match(await evaluate(viewMotion),/^(depth|flat)$/);
  for (let i=0;i<45 && (await evaluate(viewMotion))!=="depth";i++) await delay(50);
  if ((await evaluate(viewMotion))==="depth") {
    const angleCheck = await command("Runtime.evaluate",{awaitPromise:true,returnByValue:true,expression:`(async()=>{
      const atlas=new Image();
      atlas.src=get("relax-scenes").content.querySelector("#relax-foliage").getAttribute("src");
      await atlas.decode();
      const scene=document.createElement("canvas"), test=document.createElement("canvas");
      const renderer=createRelaxViewRenderer(scene);
      renderer.setFoliage(atlas);
      renderer.setScene(get("relax-panorama").lastElementChild);
      renderer.resize(720,450);
      test.width=scene.width;
      test.height=scene.height;
      const context=test.getContext("2d",{willReadFrequently:true});
      const sample=angle=>{
        renderer.draw(angle,0,1.1);
        context.drawImage(scene,0,0);
        return context.getImageData(0,0,test.width,test.height).data;
      };
      const a=sample(.00173), b=sample(.001735), c=sample(.41);
      const changed=next=>{
        let count=0;
        for (let i=0;i<a.length;i+=4) {
          if (Math.abs(a[i]-next[i])>12 || Math.abs(a[i+1]-next[i+1])>12 || Math.abs(a[i+2]-next[i+2])>12) count++;
        }
        return count/(a.length/4);
      };
      scene.getContext("webgl").getExtension("WEBGL_lose_context")?.loseContext();
      return {small:changed(b),large:changed(c)};
    })()`});
    assert.ok(angleCheck.result.value?.small<.001,"A subpixel camera step must stay visually continuous");
    assert.ok(angleCheck.result.value?.large>.025,"A large camera shift must show parallax");
  }
  await evaluate('get("relax-next").click()');
  await waitForScene("mountain");
  assert.equal(await evaluate('get("relax-scene-name").textContent'),"山间晨雾");
  await evaluate('get("idle-continue").click()');
  assert.equal(await evaluate('get("idle-dialog").open'),false);
  assert.equal(await evaluate('studyClock.update(Date.now(),true).phase'),"running");
  await evaluate('window.testClockNow += 61_000; readerClock.sync()');
  assert.equal(await evaluate('get("idle-dialog").open'),true);
  await command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await command("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  assert.equal(await evaluate('get("idle-dialog").open'),false);
  assert.equal(await evaluate('studyClock.update(Date.now(),true).phase'),"paused");
  const passage = await evaluate('material.id');
  await evaluate('get("clock-relax").click()');
  await waitForScene("mountain");
  assert.equal(await evaluate('get("idle-description").textContent'),"计时已暂停。");
  await command("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39});
  await command("Input.dispatchKeyEvent",{type:"keyUp",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39});
  await waitForScene("lighthouse");
  await evaluate('get("idle-rest").click()');
  assert.equal(await evaluate('material.id'),passage);
  await evaluate('Date.now = window.testRestoreNow');

  await evaluate(`articleReview.close(); openMaterial(sampleId); marks.clear();
    wordLearning.clear(); wordIgnores.clear(); discriminationAttempts.clear(); saveReading();
    readerSettings.recallSeconds=45; readerSettings.meaningSeconds=45; readerSettings.insertDiscrimination=false; readerSettings.order="source";
    get("inspect-dictionary-search").click()`);
  const searchWord=async word=>evaluate(`get("dictionary-search-input").value=${JSON.stringify(word)};
    get("dictionary-search-form").requestSubmit()`);
  await searchWord("adapt");
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/adopt/);
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/adept/);
  await evaluate(`get("dictionary-search-result").querySelector('[data-word-learn="adept"]').click();
    get("dictionary-search-result").querySelector('[data-word-learn="adopt"]').click();
    get("dictionary-search-result").querySelector('[data-word-learn="adapt"]').click()`);
  await searchWord("adapt");
  assert.equal(await evaluate('get("dictionary-search-result").querySelector(\'[data-word-learn="adopt"]\').disabled'),true);
  assert.equal(await evaluate('wordLearning.size'),3);
  await evaluate(`get("dictionary-search-result").querySelector('[data-word-ignore="adopt"]').click()`);
  assert.equal(await evaluate(`get("dictionary-search-result").querySelector('[data-related-ignored] [data-word-ignore="adopt"]')?.dataset.ignored`),"true");
  await evaluate(`get("dictionary-search-result").querySelector('[data-related-ignored] [data-word-ignore="adopt"]').click()`);

  await searchWord("respect");
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/respectful/);
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/respectable/);
  await searchWord("give");
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/鉴于/);
  await evaluate(`get("dictionary-search-result").querySelector('[data-word-learn="given|condition"]').click()`);
  await searchWord("given");
  assert.match(await evaluate('get("dictionary-search-result").textContent'),/过去分词/);
  assert.equal(await evaluate('[...learningTargets()].some(target=>target.cardKey==="义项｜given|condition")'),true);
  await evaluate(`get("dictionary-search").close(); showPage("vocabulary");
    const detail=[...document.querySelectorAll(".study-vocab-item")].find(el=>el.querySelector("strong").textContent==="adapt");
    detail.open=true;`);
  for (let i=0;i<15 && !(await evaluate('!!document.querySelector(".study-vocab-item [data-related-word=adapt]")'));i++) await delay(35);
  assert.equal(await evaluate('!!document.querySelector(".study-vocab-item [data-related-word=adapt]")'),true);
  const context=await evaluate('discriminationQueue({only:"given|condition"})[0]');
  assert.equal(context.type,"context");
  assert.equal(context.target.zh,"鉴于；考虑到");

  await evaluate(`openMaterial(sampleId); articleReview.open({mode:"consolidate",direct:true});
    get("article-review-body").querySelector('[data-answer-choice="remember"]').click();
    get("article-review-footer").querySelector('[data-answer-choice="correct"]').click();
    get("article-review-body").querySelector('[data-answer-choice="remember"]').click();
    get("article-review-footer").querySelector('[data-answer-choice="correct"]').click();
    get("article-review-body").querySelector('[data-answer-choice="remember"]').click();`);
  assert.match(await evaluate('get("article-review-body").querySelector("h2").textContent'),/adapt/);
  await evaluate(`get("article-review-body").querySelector("[data-confusion-open]").click();
    get("article-review-body").querySelector('[data-confusion-word="adopt"]').click();`);
  assert.equal(await evaluate('[...discriminationPairs(discriminationAttempts).values()].find(row=>row.target==="adapt" && row.other==="adopt").wrong'),1);
  const recallBefore=await evaluate('JSON.stringify([...reviewMemory])');
  await evaluate(`window.discriminationTestClock=Date.now; window.discriminationTestOffset=86400000; Date.now=()=>window.discriminationTestClock()+window.discriminationTestOffset;
    articleReview.close(); showPage("vocabulary"); get("vocab-discrimination").click()`);
  assert.equal(await evaluate('get("word-discrimination").hidden'),false);
  assert.match(await evaluate('get("word-discrimination").querySelector("h2").textContent'),/适应/);
  await evaluate(`[...get("word-discrimination").querySelectorAll("[data-discrimination-choice]")]
    .find(button=>button.getAttribute("aria-label")==="adopt").click()`);
  assert.match(await evaluate('get("word-discrimination").textContent'),/正确答案/);
  assert.match(await evaluate('get("word-discrimination").textContent'),/收养/);
  assert.equal(await evaluate('JSON.stringify([...reviewMemory])'),recallBefore);
  assert.equal(await evaluate('[...discriminationPairs(discriminationAttempts).values()].find(row=>row.target==="adapt" && row.other==="adopt").wrong'),2);
  const eventCount=await evaluate('discriminationAttempts.size');
  await evaluate(`get("word-discrimination").querySelector('[data-discrimination-action="next"]').click();
    get("word-discrimination").querySelector('[data-discrimination-action="skip"]')?.click()`);
  assert.equal(await evaluate('discriminationAttempts.size'),eventCount);
  assert.equal(await evaluate('decodeReadingBackup(backupSnapshot()).discriminationAttempts.length'),eventCount);
  assert.equal(await evaluate('decodeReadingBackup(backupSnapshot()).wordLearning.length'),4);

  await evaluate(`articleReview.close(); openMaterial(sampleId); sessionStorage.clear();
    window.discriminationTestOffset+=86400000;
    readerSettings.insertDiscrimination=true;
    articleReview.open({mode:"consolidate",direct:true});
    for(let i=0;i<3;i++){
      get("article-review-body").querySelector('[data-answer-choice="remember"]').click();
      get("article-review-footer").querySelector('[data-answer-choice="correct"]').click();
    }`);
  assert.match(await evaluate('get("word-discrimination").textContent'),/穿插辨析/);
  await evaluate(`get("word-discrimination").querySelector('[data-discrimination-action="skip"]').click()`);
  assert.equal(await evaluate('get("word-discrimination").hidden'),true);
  assert.match(await evaluate('get("article-review-body").querySelector("h2").textContent'),/given/);
  await evaluate('articleReview.close(); showPage("vocabulary"); get("vocab-dictionary").click()');
  await command("Emulation.setDeviceMetricsOverride",{width:420,height:780,deviceScaleFactor:1,mobile:false});
  await searchWord("adapt");
  const mobile=await evaluate(`(() => {
    const dialog=get("dictionary-search");
    const row=dialog.querySelector("[data-related-word=adapt]");
    return {hasActions:!!row?.querySelector("[data-word-learn]"),fits:dialog.scrollWidth<=dialog.clientWidth+1};
  })()`);
  assert.deepEqual(mobile,{hasActions:true,fits:true});
  await command("Emulation.clearDeviceMetricsOverride");
  await evaluate('Date.now=window.discriminationTestClock');

  const smartId="article_judu_smart:reading";
  const fixture=await evaluate(`(() => {
    get("dictionary-search").close();
    articleReview.close(); marks.clear(); wordLearning.clear(); wordIgnores.clear(); discriminationAttempts.clear();
    reviewMemory.clear(); dueDates.clear(); ratings.clear(); sessionStorage.clear(); localStorage.removeItem(readingStorage);
    const make=(id,text)=>decodePaperPack({format:"judu-reading",version:2,paper:{id,title:id,language:"en"},
      sections:[{type:"reading",sentences:[{id:"s1",paragraph:1,text},...Array.from({length:20},(_,i)=>
        ({id:"s"+(i+2),paragraph:i+2,text:"Another line for returning to the earlier reading position."}))],questions:[]}]});
    const first=make("article_judu_smart","A volcano watched the road as a child hid near a tree.");
    const second=make("article_judu_other","Given the circumstances, a hedgehog went home.");
    for (const [id,pack] of [["article_judu_smart",first],["article_judu_other",second]]) storedPapers.set(id,pack);
    catalogue=paperCatalogue();
    Object.assign(readerSettings,{reviewIntensity:"custom",reviewNewLimit:2,reviewDueLimit:1,reviewRange:"all",
      order:"shuffle",insertDiscrimination:true,keyQuick1:"v",keyQuick2:"",keyQuickForgot:"f",keyNext:"f"});
    const id="article_judu_smart:reading", other="article_judu_other:reading";
    openMaterial(other);
    toggleMark(wordTarget(bySentence.get("s1"),4));
    changeWordLearning("given|condition",other,true,"article");
    const tomorrow=Date.now()+86400000;
    dueDates.set("义项｜given|condition",tomorrow);
    openMaterial(id);
    const picked=[1,2,4,7,11].map(index=>wordTarget(bySentence.get("s1"),index));
    for (const target of picked) toggleMark(target);
    dueDates.set(picked[2].cardKey,tomorrow);
    dueDates.set(picked[0].cardKey,Date.now()-90000);
    changeWordLearning("adapt",id,true,"article");
    changeWordLearning("adopt",id,true);
    dueDates.set("adapt",tomorrow);
    const actualNow=Date.now;
    Date.now=()=>actualNow()-3600000;
    saveDiscrimination("adapt","adopt","wrong",{confirmed:true,source:id});
    Date.now=actualNow;
    renderReviewReminders();
    const local=groupCards(learningTargets({articleId:id}));
    const now=Date.now();
    const {entries}=reviewCatalog.select(local,{mode:"pending",range:"all",now});
    const expected=takePassageReviewBatch(rankDueReviewCards(entries,now),{new:2,due:1}).map(({key})=>key);
    get("reader").scrollTop=285;
    return {expected,scheduled:picked[2].cardKey};
  })()`);
  const reviewText=()=>evaluate('get("article-review-body").textContent');
  const drillState=()=>evaluate('get("word-discrimination").dataset.discriminationPhase ?? null');
  const reviewAction=action=>evaluate('get("article-review-body").querySelector("[data-article-review-action='+action+']").click()');
  const keypress=async (key,autoRepeat=false)=>{
    const keyCode=key==="Escape" ? 27 : key.toUpperCase().charCodeAt(0);
    const code=key==="Escape" ? key : (/\d/.test(key) ? "Digit"+key : "Key"+key.toUpperCase());
    const input={key,code,windowsVirtualKeyCode:keyCode};
    await command("Input.dispatchKeyEvent",{type:"keyDown",...input,autoRepeat});
    await command("Input.dispatchKeyEvent",{type:"keyUp",...input});
  };
  await evaluate('get("review-tab").click()');
  assert.match(await reviewText(),/到期 1 · 新卡 3 · 待辨析 1/);
  assert.match(await evaluate('get("article-review-badge").textContent'),/待复习 1 · 新词 3/);
  assert.equal(await evaluate('priorityReviewCandidates().some(({key})=>key==="adopt")'),true);
  assert.deepEqual(await evaluate('[...get("article-review-body").querySelectorAll("button")].map(button=>button.textContent)'),["开始复习"]);
  await reviewAction("start");
  const cachedRound=()=>evaluate('JSON.parse(sessionStorage.getItem("judu-reader.timed-recall.v1:"+material.id))');
  const firstRound=await cachedRound();
  assert.deepEqual(firstRound.queue.map(([key])=>key),fixture.expected);
  for (let index=0;index<3;index++) { await answer("remember"); await answer("correct"); }
  assert.equal(await drillState(),"answer");
  assert.equal(await evaluate('material.id'),smartId);
  assert.match(await evaluate('get("word-discrimination").querySelector("h2").textContent'),/适应.*动词/);
  assert.equal(await evaluate('get("review-undo").hidden'),true);
  const drillButtons=await evaluate(`[...get("word-discrimination").querySelectorAll("[data-discrimination-choice]")]
    .map(button=>[button.getAttribute("aria-label"),button.querySelector("kbd").textContent,button.querySelector("kbd").hidden])`);
  assert.equal(drillButtons.length,3);
  assert.equal(drillButtons[0][1],"V");
  assert.equal(drillButtons[1][2],true);
  assert.equal(drillButtons[2][1],"F");
  await keypress("Escape");
  assert.equal(await evaluate('get("article-review").hidden'),true);
  assert.equal(await evaluate('discriminationAttempts.size'),1);
  const anchorTop=await evaluate('bySentencePosition.get('+JSON.stringify(firstRound.line.token)+').getBoundingClientRect().top');
  assert.ok(Math.abs(anchorTop-firstRound.line.top)<=2);
  await evaluate('get("review-tab").click(); get("inspect-explain-tab").click()');
  assert.equal(await evaluate('get("article-review").hidden'),true);
  await evaluate('get("review-tab").click()');
  assert.equal(await drillState(),"answer");
  await keypress("2");
  await keypress("4");
  await keypress("5");
  assert.equal(await drillState(),"answer");
  const beforeDrill=await evaluate('JSON.stringify([...reviewMemory])');
  await keypress("f");
  assert.equal(await drillState(),"feedback");
  await keypress("f",true);
  assert.equal(await drillState(),"feedback");
  assert.equal(await evaluate('JSON.stringify([...reviewMemory])'),beforeDrill);
  assert.equal(await evaluate('discriminationAttempts.size'),2);
  await keypress("Escape");
  await evaluate('get("review-tab").click()');
  assert.equal(await drillState(),"feedback");
  assert.equal(await evaluate('discriminationAttempts.size'),2);
  await keypress("f");
  assert.equal(await evaluate('get("article-review").dataset.phase'),"complete");
  assert.match(await reviewText(),/普通回想 · 通过 3 张/);
  assert.match(await reviewText(),/易混词辨析 · 正确 0 · 错误 0 · 不确定 1/);
  assert.match(await reviewText(),/继续复习 · 剩余 1 项/);
  assert.equal(await evaluate('reviewActivity.get(material.id).full'),false);
  await keypress("f");
  assert.equal(await evaluate('get("article-review").dataset.phase'),"answer");
  assert.equal((await cachedRound()).queue.length,1);
  await answer("remember"); await answer("correct");
  assert.match(await reviewText(),/当前待复习已完成/);
  assert.equal(await evaluate('reviewMemory.has('+JSON.stringify(fixture.scheduled)+')'),false);
  await reviewAction("exit");
  await evaluate('get("review-tab").click()');
  assert.match(await reviewText(),/下一次复习/);

  await evaluate(`articleReview.close(); openMaterial("article_judu_other:reading");
    marks.clear(); readerSettings.insertDiscrimination=false; get("review-tab").click()`);
  assert.equal(await evaluate('!!get("article-review-body").querySelector("[data-article-review-action=start]")'),false);
  assert.doesNotMatch(await reviewText(),/待辨析/);
  await evaluate('articleReview.close(); readerSettings.insertDiscrimination=true; get("review-tab").click()');
  assert.match(await reviewText(),/到期 0 · 新卡 0 · 待辨析 1/);
  await reviewAction("start");
  assert.match(await evaluate('get("word-discrimination").textContent'),/这个词在句子里是什么意思/);
  await evaluate('get("word-discrimination").querySelector("[data-discrimination-action=skip]").click()');
  assert.match(await reviewText(),/跳过 1/);
  assert.equal(await evaluate('discriminationAttempts.size'),2);
  await evaluate('articleReview.close(); showPage("vocabulary"); get("vocab-matching").click()');
  assert.equal(await evaluate('get("matching").hidden'),false);
  await evaluate('get("matching").querySelector("[data-article-review-action=setup]").click()');
  assert.equal(await evaluate('currentPage'),"vocabulary");

  assert.deepEqual(errors,[]);
  console.log("Verified reading, global review, scoped queues, separate recall and discrimination results, keyboard controls, session restoration, vocabulary practice, and relaxation.");
} finally {
  socket?.close();
  await Promise.all([stop(chrome),stop(server)]);
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
