import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {createContext,runInContext} from "node:vm";

function loadModules() {
  const values = new Map();
  const localStorage = {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key,value) => values.set(key,value),
    removeItem: (key) => values.delete(key),
  };
  const context = createContext({
    BUILTIN_PAPERS:[{id:"cet4_2099_01_1",sections:{c2:{embeddedSample:true}}}], FSRS:{fsrs:()=>({})}, localStorage,
    window:{addEventListener(){}}, setTimeout, clearTimeout,
  });
  for (const module of ["library","library-view","review-catalog","review-memory","word-relations","word-learning","learning-state","study-log","study-clock"]) {
    const filename = `prototype-${module}.js`;
    runInContext(readFileSync(new URL(`../${filename}`,import.meta.url),"utf8"),context,{filename});
  }
  return (source) => JSON.parse(runInContext(`JSON.stringify((()=>{${source}})())`,context));
}

test("archive filters show only matching reading sections while original-only files remain browsable",()=>{
  const run=loadModules();
  const result=run(`
    const rows=[
      {id:"cet4_2025_12_1",title:"2025年12月 · 第一套",sections:{a:{},c1:{}},pdf:"one.pdf"},
      {id:"cet4_2026_06_1",title:"2026年6月 · 第一套",sections:{},pdf:"two.pdf"},
      {id:"article_reading_sample",title:"新资料",category:"日语阅读",sections:{reading:{language:"ja"}}},
    ];
    const progress=(id)=>id.endsWith(":c1") ? "complete" : "unread";
    const selected=(filters)=>selectArchivePapers(rows,filters,progress);
    return {all:selected({}).map(({id})=>id),year:selected({year:"2026"}).map(({id})=>id),
      complete:selected({status:"complete"})[0].sections.map(({id})=>id),
      category:selected({category:"日语阅读",query:"日语"}).map(({id})=>id)};
  `);
  assert.deepEqual(result.all,["cet4_2025_12_1","cet4_2026_06_1","article_reading_sample"]);
  assert.deepEqual(result.year,["cet4_2026_06_1"]);
  assert.deepEqual(result.complete,["cet4_2025_12_1:c1"]);
  assert.deepEqual(result.category,["article_reading_sample"]);
});

test("home and the right-hand queue can select the same eligible due cards",()=>{
  const run = loadModules();
  const result = run(`
    const article="cet4_2025_12_1:a", deleted="cet4_2021_12_1:b";
    const valid={key:"a",sentences:[{id:"s1",en:"Take ___1___."},{id:"s2",en:"A second line."}]};
    let solved=false;
    const word=(key,extra={})=>({materialId:article,sentence:"s2",start:0,end:0,text:key,cardKey:key,...extra});
    const rows=[
      word("lost",{materialId:deleted}),
      word("work"),word("work",{start:4,end:4,entry:{meaning:"工作"}}),
      word("new"),word("future"),word("missing"),word("outside"),
      word("look up",{start:1,end:2}),
      word("detail",{contextual:true,sentence:"s1",sourceText:"Take ___1___."}),
      word("stale",{contextual:true,sentence:"s2",sourceText:"Earlier wording."}),
    ];
    const now=+new Date(2026,11,4,12);
    const catalog=createReviewCatalog({
      sources:id=>id===article?valid:null,positions:()=>rows,
      inRange:(item,range)=>range!=="cet4"||item.cardKey!=="outside",
      meaning:item=>item.cardKey!=="missing",
      timing:key=>({reviewed:key!=="new",at:key==="future"?now+61000:now}),
      finished:()=>solved,
    });
    const groups=catalog.byArticle(), cards=groups.get(article);
    const options={range:"cet4",now};
    const home=catalog.select(cards,options);
    const queue=catalog.select(cards,{...options,mode:"due"});
    const subset=catalog.select(cards,{...options,mode:"due",scope:"phrases",seen:new Set(["work"])});
    const seen=catalog.select(cards,{...options,mode:"due",seen:new Set(["work"])});
    solved=true;
    const unlocked=catalog.select(cards,{...options,mode:"due"});
    const quick=catalog.select(cards,{...options,mode:"quick"});
    return {articles:[...groups.keys()],meaning:cards[0].target.entry.meaning,occurrences:cards[0].occurrences.length,
      queue:queue.entries.map(x=>x.key),fromHome:home.entries.filter(x=>x.state==="due").map(x=>x.key),
      summary:summarizeReviewCards(home,now),subset:subset.entries.map(x=>x.key),seen:seen.entries.map(x=>x.key),
      unlocked:unlocked.entries.map(x=>x.key),quick:quick.entries.map(x=>x.key)};
  `);
  assert.deepEqual(result.articles,["cet4_2025_12_1:a"]);
  assert.equal(result.meaning,"工作");
  assert.equal(result.occurrences,2);
  assert.deepEqual(result.queue,["work","look up"]);
  assert.deepEqual(result.fromHome,result.queue);
  assert.equal(result.summary.due,2);
  assert.equal(result.summary.newCount,1);
  assert.equal(result.summary.waiting,1);
  assert.equal(result.summary.unavailable,1);
  assert.deepEqual(result.subset,["look up"]);
  assert.deepEqual(result.seen,["look up"]);
  assert.deepEqual(result.unlocked,["work","look up","detail"]);
  assert.equal(result.quick.includes("detail"),false);
});

test("restore keeps local conflicts, latest bookmarks, and collection identities across repeat imports",()=>{
  const run = loadModules();
  const result = run(`
    const article="cet4_2025_12_1:c2", other="cet4_2025_12_2:c2", text="One two three.";
    const position=(at,word)=>({sentence:"s1",text,word,paragraph:1,label:"",updatedAt:at});
    const state=createLearningState({
      get:()=>localStorage.getItem("fixture"),
      set:value=>localStorage.setItem("fixture",value),
      remove:()=>localStorage.removeItem("fixture"),
    });
    const c=state.collections, marks=c.marks;
    c.marks.set("local",{materialId:article,cardKey:"one",text:"one"});
    c.choices.set(article,{"51":"B"});
    c.ratings.set("one","remembered");
    c.readingPositions.set(article,position(30,2));
    state.save(article);
    const incoming=createLearningState({get:()=>null}).snapshot(other);
    incoming.marks=[["local",{materialId:article,cardKey:"one",text:"another spelling"}],
      ["imported",{materialId:other,cardKey:"two",text:"two"}]];
    incoming.choices=[[article,{"51":"A","52":"D"}]];
    incoming.reviewMemory=[["one",{external:true}],["two",{external:true}]];
    incoming.startedPassages=[other];
    incoming.readingPositions=[[article,position(20,0)],[other,position(40,1)]];
    const args={last:article,exists:()=>true,restoreBooks:()=>{}};
    const first=state.restore(incoming,args);
    state.restore(incoming,args);
    return {first,same:marks===state.collections.marks,learning:state.snapshot(first)};
  `);
  assert.equal(result.first,"cet4_2025_12_1:c2");
  assert.equal(result.same,true);
  assert.deepEqual(result.learning.marks.map(([,target])=>target.text),["two","one"]);
  assert.deepEqual(result.learning.choices[0][1],{"51":"B","52":"D"});
  assert.deepEqual(result.learning.reviewMemory,[["two",{external:true}]]);
  assert.deepEqual(result.learning.readingPositions.map(([,position])=>position.word),[2,1]);
});

test("the passage batch preserves priority and applies independent due and new limits",()=>{
  const run=loadModules();
  const result=run(`
    const state=["new","due","due","scheduled","new","due","new"];
    const ranked=state.map((state,key)=>({state,key}));
    const limited=takePassageReviewBatch(ranked,{new:2,due:1}).map(({key})=>key);
    const large=Array.from({length:140},(_,key)=>({state:key%2 ? "new" : "due",key}));
    const first=takePassageReviewBatch(large,{new:Infinity,due:Infinity});
    const second=takePassageReviewBatch(large.slice(first.length),{new:Infinity,due:Infinity});
    return {limited,first:first.length,secondStart:second[0].key,second:second.length};
  `);
  assert.deepEqual(result,{limited:[0,1,4],first:60,secondStart:60,second:60});
});

test("a failed book restore rolls back the reading storage and in-memory collections",()=>{
  const run = loadModules();
  const result = run(`
    const article="cet4_2025_12_1:c2", other="cet4_2025_12_2:c2", key="restore-fixture";
    const storage={get:()=>localStorage.getItem(key),set:value=>localStorage.setItem(key,value),remove:()=>localStorage.removeItem(key)};
    const state=createLearningState(storage);
    state.collections.closeReadPassages.add(article);
    state.save(article);
    const prior=storage.get();
    const incoming=createLearningState({get:()=>null}).snapshot(other);
    incoming.closeReadPassages.push(other);
    let failed=false;
    try { state.restore(incoming,{last:article,exists:()=>true,restoreBooks(){throw new Error("Broken book");}}); }
    catch(error) { failed=error.message==="Broken book"; }
    return {failed,rolledBack:storage.get()===prior,completed:[...state.collections.closeReadPassages]};
  `);
  assert.deepEqual(result,{failed:true,rolledBack:true,completed:["cet4_2025_12_1:c2"]});
});

test("daily word intervals and reviewed words are deduplicated on import",()=>{
  const run = loadModules();
  const result = run(`
    const id="cet4_2025_12_1:c2", day="2026-12-04", log=createStudyLog();
    const current=decodeStudyDays([[day,{words:[[id,[["s1",[0,10]]]]],sentences:[[id,["s1"]]],
      marked:[["position1",{article:id,at:1,active:true,word:"en:work"}],
        ["position2",{article:id,at:2,active:true,word:"en:work"}]],
      reviews:[["earlier",{article:id,at:3,active:true}],
        ["different-sense",{article:id,at:4,active:true,word:"en:work"}],
        ["phrase",{article:id,at:5,active:true,word:null}]],
      completed:[[id,{article:id,at:6,active:true}]],
    }]]);
    const overlap=decodeStudyDays([[day,{words:[[id,[["s1",[5,15]]]]],
      marked:[["position1",{article:id,at:12,active:false,word:"en:work"}]],
    }]]);
    log.restore(current);
    log.restore(overlap);
    log.restore(current);
    const data=log.days.get(day);
    const totals=summarizeStudyDay(data);
    const counts=studyVocabularyActivity(data,()=> "en:work");
    const roundTrip=decodeStudyDays(log.snapshot()).get(day);
    return {words:totals.words,sentences:totals.sentences,reviewed:totals.reviews,completed:totals.completed,
      counts,preserved:JSON.stringify(encodeStudyDay(roundTrip))===JSON.stringify(encodeStudyDay(data)),
      heat:studyActivityLevel(totals,"all")};
  `);
  assert.deepEqual(result,{words:15,sentences:1,reviewed:3,completed:1,counts:{marked:1,learned:1},preserved:true,heat:2});
});

test("the timing model stops accumulating after the idle limit",()=>{
  const run = loadModules();
  const result = run(`
    const clock=createStudyClock(()=>30000);
    clock.activity(0,true,true);
    clock.update(10000,false);
    clock.update(20000,true);
    const idle=clock.update(50000,true);
    const resumed=clock.setRunning(true,60000,true);
    return {idle,resumed,elapsed:clock.update(65000,true).elapsed};
  `);
  assert.deepEqual(result.idle,{phase:"confirm",visible:true,elapsed:20000});
  assert.deepEqual(result.resumed,{phase:"running",visible:true,elapsed:20000});
  assert.equal(result.elapsed,25000);
});

test("priority review weighs corpus breadth and recent misses while protecting long-overdue cards",()=>{
  const run = loadModules();
  const order = run(`
    const now = 15*priorityReviewDay;
    const card = (key,state,at = 0) => ({key,state,at,target:key});
    const candidates = [
      card("rare","new"),card("common","new"),card("future","scheduled",now+1),
      card("long-overdue","due",now-7*priorityReviewDay),card("current-due","due",now),
      card("repeated-miss","due",now),card("imports","new"),
    ];
    const spread = {
      common:{exam:4,hits:9},future:{exam:10},imports:{other:4,hits:10},
    };
    return rankPriorityReviews(candidates,{now,frequency:key=>spread[key],misses:key=>key==="repeated-miss"?3:0})
      .map(({key})=>key);
  `);
  assert.deepEqual(order,["long-overdue","common","imports","repeated-miss","current-due","rare"]);
});
