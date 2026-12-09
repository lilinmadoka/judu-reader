import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {createContext,runInContext} from "node:vm";

function useWords(source) {
  const context=createContext({wordIgnores:new Map(), familyLinks:()=>[], validReadingMaterialId:id=>id==="sample:c2"});
  for (const module of ["word-relations","word-learning"]) {
    const file=new URL(`../prototype-${module}.js`,import.meta.url);
    runInContext(readFileSync(file,"utf8"),context);
  }
  return JSON.parse(runInContext(`JSON.stringify((()=>{${source}})())`,context));
}

test("curated word relationships retain spelling, family and independent usages",()=>{
  const result=useWords(`
    const entries=id=>[...baseRelations(id)].map(([word,row])=>[word,[...row.types]]);
    return {adapt:entries("adapt"),respect:entries("respect"),give:entries("give"),
      given:targetLexeme({text:"Given",sourceText:"Given the circumstances, we stayed home."}),
      participle:targetLexeme({text:"given",sourceText:"We were given a book."}),
      ambiguous:targetLexeme({text:"given",sourceText:"An isolated given."}),
      diffs:relatedAlignment("quiet","quite").changes.map(set=>[...set]),
    };
  `);
  assert.deepEqual(result.adapt,[["adopt",["spelling"]],["adept",["spelling"]]]);
  assert.deepEqual(result.respect.find(([word])=>word==="respectful"),["respectful",["family","derived"]]);
  assert.ok(result.give.some(([word,types])=>word==="given|condition" && types.includes("usage")));
  assert.equal(result.given,"given|condition");
  assert.equal(result.participle,"given|participle");
  assert.equal(result.ambiguous,"given");
  assert.deepEqual(result.diffs,[[4,3],[4,3]]);
});

test("question generation uses real contrast, selects verified context, and rejects duplicate choices",()=>{
  const result=useWords(`
    const adapt=lexicalEntry("adapt"), adopt=lexicalEntry("adopt");
    const context=makeDiscriminationQuestion(lexicalEntry("given|condition"),[],
      {source:"Given the circumstances, we left.",focus:"given|participle"});
    const alternate=makeDiscriminationQuestion(lexicalEntry("given|condition"),[],
      {source:"They were given a book."});
    const adept=lexicalEntry("adept");
    return {context,alternate,ambiguity:makeDiscriminationQuestion(adapt,[{...adopt,zh:"适应"}]),
      wrongFocus:makeDiscriminationQuestion(adapt,[{...adopt,zh:"适应"},adept],{focus:"adopt"}),
      keptFocus:makeDiscriminationQuestion(adapt,[{...adopt,zh:"适应"},adept],{focus:"adept"}),
      missingPart:makeDiscriminationQuestion({...adapt,pos:""},[adopt],{focus:"adopt"}),
      reverse:makeDiscriminationQuestion(adapt,[adopt,lexicalEntry("adept")])};
  `);
  assert.equal(result.context.type,"context");
  assert.equal(result.context.original,true);
  assert.equal(result.context.focus,"given|participle");
  assert.equal(result.context.options.length,3);
  assert.equal(result.alternate.original,false);
  assert.equal(result.ambiguity,null);
  assert.equal(result.wrongFocus,null);
  assert.equal(result.keptFocus.focus,"adept");
  assert.equal(result.missingPart,null);
  assert.deepEqual(result.reverse.options.map(row=>row.id),["adapt","adopt","adept"]);
});

test("direction, review spacing, unknown choices and repeated backup imports retain independent histories",()=>{
  const result=useWords(`
    const at=1724000000000;
    const event=(target,other,outcome,t,confirmed)=>({target,other,outcome,at:at+t,confirmed,source:"sample:c2"});
    const rows=[
      ["event-0001",event("adapt","adopt","wrong",0,true)],
      ["event-0002",event("adopt","adapt","wrong",1,false)],
      ["event-0003",event("adapt","adopt","correct",2,true)],
      ["event-0004",event("adapt","adopt","correct",86400003,true)],
      ["event-0005",event("adapt","adopt","correct",4,true)],
    ];
    const attempts=mergeWordRecords(rows,decodeDiscriminationAttempts(rows));
    const pairs=[...discriminationPairs(attempts).values()];
    const pins=mergeWordRecords([["adapt",{at:at+1,active:false,source:"sample:c2"}]],
      decodeWordLearning([["adapt",{at,active:true,source:"sample:c2"}]]));
    return {attempts:attempts.length,pairs,pins};
  `);
  assert.equal(result.attempts,5);
  assert.equal(result.pairs[0].wrong,1);
  assert.equal(result.pairs[0].streak,2);
  assert.equal(result.pairs[0].due-result.pairs[0].lastAt,3*86400000);
  assert.equal(result.pairs[1].wrong,0);
  assert.equal(result.pins[0][1].active,false);
});
