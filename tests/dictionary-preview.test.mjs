import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createContext, runInContext} from "node:vm";
import test from "node:test";

const vm=createContext({});
for(const name of ["prototype-dictionary-data.js","prototype-dictionary.js","prototype-lexicon-view.js"]){
  runInContext(readFileSync(new URL("../"+name,import.meta.url),"utf8"),vm,{filename:name});
}
const evaluate=code=>JSON.parse(runInContext("JSON.stringify("+code+")",vm));
const present=text=>evaluate(`dictionaryLookupView(offlineEntry(${JSON.stringify(text)},${JSON.stringify(text)}),
  {surface:${JSON.stringify(text)},language:"en",source:"ECDICT"})`);

test("the full dictionary supplies distinct verb senses of run without omitting the noun",()=>{
  const result=present("run");
  assert.deepEqual(result.peek[0],{label:"动词",meaning:"奔跑；经营；运行"});
  assert.equal(result.peek[1].label,"名词");
  assert(result.common.some(row=>row.label==="形容词"));
  assert.deepEqual(result.common.find(row=>row.label==="动词").senses.map(row=>row.pos),["不及物动词","及物动词"]);
});

test("both leaf/leave and found/find remain visible with original inflection labels",()=>{
  assert.deepEqual(present("leaves").forms.map(({head})=>head),["leave","leaf"]);
  assert.equal(present("found").forms[0].head,"find");
  assert.match(present("found").forms[0].type,/过去式/);
  assert.equal(present("crane").peek[0].meaning,"鹤；起重机");
});

test("display grouping deduplicates exact rows without merging evidence, POS or origin",()=>{
  const groups=evaluate(`senseGroups([["及物动词","产生","", "a"],["及物动词","产生","", "a"],
    ["不及物动词","产生","", "a"],["及物动词","产生","", "b"],["缩写","A and B"]],
    i=>i===1?"ECDICT":"句读词条")`);
  assert.equal(groups[0].label,"动词");
  assert.equal(groups[0].senses.length,3);
  assert.deepEqual(groups[0].senses[0].sources,["句读词条","ECDICT"]);
  assert.equal(groups[1].label,"缩写");
});

test("long meanings are not clipped mid-gloss or split inside parentheses",()=>{
  assert.deepEqual(evaluate(`glossarySegments("甲（乙，丙）；丁")`),["甲（乙，丙）","丁"]);
  const gloss="在需要正式书面语言的特定情况下向管理部门或其他政府机关提交书面陈述说明所发生的完整事件";
  const view=evaluate(`dictionaryLookupView({head:"x",senses:[["动词",${JSON.stringify(gloss)}]]},
     {surface:"x",language:"en",source:"ECDICT"})`);
  assert.equal(view.peek[0].meaning,"完整释义见详解");
  assert.equal(view.common[0].senses[0].meaning,gloss);
});

test("same spelling and sentence retain distinct positions and never manufacture a card key",()=>{
  const positions=evaluate(`(() => {
    const material={version:1}, sentence={display:"record 🙂 record",words:[{char:0,text:"record"},{char:10,text:"record"}]};
    const copy={materialId:"article_x:reading",sentence:"s1",sourceText:sentence.display,text:"record",cardKey:"record"};
    const first=lexiconOccurrence({...copy,start:0,end:0},sentence,material);
    const second=lexiconOccurrence({...copy,start:1,end:1},sentence,material);
    return {first,second,equal:lexiconOccurrenceMatches(first,second),
      old:lexiconOccurrenceMatches(first,lexiconOccurrence({...copy,start:0,end:0},sentence,{version:1})),
      key:copy.cardKey, invalid:lexiconOccurrence({...copy,text:"cord",start:0,end:0},sentence,material)};
  })()`);
  assert.deepEqual(positions.second.spans,[[10,16]]);
  assert(!positions.equal && !positions.old);
  assert(!("cardKey" in positions.first));
  assert.equal(positions.key,"record");
  assert.equal(positions.invalid,null);
});
