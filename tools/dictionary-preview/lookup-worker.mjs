// Sequential alignment follows the Phase 1.1 original-source reconstruction test.
import winkNLP from "wink-nlp";
import englishModel from "wink-eng-lite-web-model";

const whitespace = /^\p{White_Space}*$/u;
let nlp, last;

function alignSource(source) {
  nlp ??= winkNLP(englishModel);
  const tokens = nlp.readDoc(source).tokens();
  const words = tokens.out(nlp.its.value), gaps = tokens.out(nlp.its.precedingSpaces);
  const parts = tokens.out(nlp.its.pos), lemmas = tokens.out(nlp.its.lemma);
  const rows = [];
  let cursor = 0;
  for (let i=0;i<words.length;i++) {
    const word = words[i];
    if (!word) return null;
    let start = cursor;
    const gap = gaps[i] || "";
    if (whitespace.test(gap) && source.startsWith(gap+word,cursor)) start += gap.length;
    else while (start<source.length && !source.startsWith(word,start) && whitespace.test(source[start])) start++;
    if (!source.startsWith(word,start)) return null;
    cursor = start+word.length;
    rows.push({start,end:cursor,lemma:lemmas[i],pos:parts[i],word});
  }
  return whitespace.test(source.slice(cursor)) ? rows : null;
}

self.onmessage = ({data:{id,source,spans}}) => {
  try {
    if (last?.source!==source) last={source, rows:alignSource(source)};
    const [start,end] = spans[0];
    const rows = last.rows?.filter(row=>row.start>=start && row.end<=end && !whitespace.test(row.word));
    if (rows?.[0]?.start===start && rows.at(-1)?.end===end) {
      self.postMessage({id,aligned:true,pos:rows[0].pos,lemma:rows.map(row=>row.lemma).join(" ")});
      return;
    }
  } catch {
    // The application retains the usual dictionary if alignment or model initialization fails.
  }
  self.postMessage({id,aligned:false});
};
