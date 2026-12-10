// Whole-text offsets use JavaScript UTF-16. Each pair of brackets marks one occurrence.
export function marked(text) {
  const spans = [];
  let source = "", last = 0;
  for (const match of text.matchAll(/⟦([^⟧]+)⟧/gu)) {
    source += text.slice(last, match.index);
    const start = source.length;
    source += match[1];
    spans.push([start, source.length]);
    last = match.index + match[0].length;
  }
  return {source:source + text.slice(last), spans};
}

const edges = [
  ["leading-trailing","  We ⟦record⟧ results.   ","record","VERB"],
  ["smart-quotes","‘It’s over,’ she ⟦said⟧.","say","VERB"],
  ["curly-contraction","She ⟦couldn’t⟧ take the last bus.",null,null],
  ["straight-contraction","I ⟦can't⟧ answer the bell.",null,null],
  ["negative","We didn't ⟦issue⟧ a warning.","issue","VERB"],
  ["possessive","The maple’s ⟦leaves⟧ fell.","leaf","NOUN"],
  ["dash","We ⟦re-entered⟧ the hall—quietly.","re-enter","VERB"],
  ["hyphen","The ⟦low-income⟧ families applied.","low-income","ADJ"],
  ["nonbreak-hyphen","Our ⟦co‑op⟧ opens Friday.","co‑op","NOUN"],
  ["ellipsis","Before long… the bell ⟦rang⟧.","ring","VERB"],
  ["decimal","After 3.14 seconds the clock ⟦stopped⟧.","stop","VERB"],
  ["abbreviation","Dr. Lee checked the ⟦U.S.⟧ figures.",null,null],
  ["abbreviation","Mrs. Li ⟦found⟧ the folder.","find","VERB"],
  ["crlf","The ship\r\n⟦leaves⟧ after dawn.","leave","VERB"],
  ["tab","The last train\t⟦leaves⟧ at midnight.","leave","VERB"],
  ["nbsp","The old\u00a0⟦record⟧ was scratched.","record","NOUN"],
  ["thin-space","The memo\u2009⟦arrived⟧ at noon.","arrive","VERB"],
  ["ideographic-space","A crane　⟦spread⟧ its wings.","spread","VERB"],
  ["emoji","🕰️ The night train ⟦leaves⟧ the station.","leave","VERB"],
  ["astral-target","Please copy the symbol ⟦🧭⟧ here.",null,null],
  ["nfc","The ⟦résumé⟧ was two pages.","résumé","NOUN"],
  ["nfd","The ⟦résumé⟧ was two pages.","résumé","NOUN"],
  ["script-mix","The label read 東京, then the train ⟦left⟧.","leave","VERB"],
  ["repeat","To ⟦record⟧ the payment, Ken opened the old paper record.","record","VERB"],
  ["repeat","To record the payment, Ken opened the old paper ⟦record⟧.","record","NOUN"],
  ["repeat","The ⟦bank⟧ by the bank was quiet.","bank","NOUN"],
  ["repeat","The bank by the ⟦bank⟧ was quiet.","bank","NOUN"],
  ["word-boundary","When we ⟦found⟧ the ring, we called the owner.","find","VERB"],
  ["homograph","They plan to ⟦found⟧ an independent school.","found","VERB"],
  ["punctuation","The operator said, “the ⟦crane⟧ is ready.”","crane","NOUN"],
  ["newlines","In the marsh\n\nwe saw a ⟦crane⟧.","crane","NOUN"],
  ["soft-hyphen","The re\u00adprint of the ⟦issue⟧ was long.","issue","NOUN"],
  ["punctuation","(*The ⟦draft⟧*) was marked in red.","draft","NOUN"],
  ["zh","这本⟦词典⟧在桌子上。",null,null,"zh"],
  ["ja","⟦辞書⟧を開く。",null,null,"ja"],
  ["fr","Il a fermé la ⟦porte⟧.",null,null,"fr"],
];
export const edgeCases = edges.map(([kind, text, lemma, pos, language="en"],index) =>
  ({id:`edge-${index+1}`, kind, ...marked(text), lemma, pos, language}));

const phrases = [
  ["figure out","Can you ⟦figure out⟧ the cause?"],
  ["figure out","She ⟦figured⟧ it ⟦out⟧ alone."],
  ["take off","The plane will ⟦take off⟧ at noon."],
  ["take off","Please ⟦take⟧ them ⟦off⟧ first."],
  ["look up","Use the index to ⟦look up⟧ the word."],
  ["look up","Why don't you ⟦look⟧ it ⟦up⟧?"],
  ["look up","Please ⟦look⟧ the unfamiliar term ⟦up⟧."],
  ["turn down","They might ⟦turn down⟧ the offer."],
  ["turn down","She ⟦turned⟧ it ⟦down⟧."],
  ["give up","We will not ⟦give up⟧ today."],
  ["put off","Do not ⟦put off⟧ the work."],
  ["put off","They ⟦put⟧ the quarterly meeting ⟦off⟧ until Friday."],
  ["bring up","Don't ⟦bring⟧ it ⟦up⟧ after lunch."],
  ["carry out","Can they ⟦carry out⟧ the plan?"],
  ["pick up","Can you ⟦pick⟧ them ⟦up⟧?"],
  ["set aside","Please ⟦set aside⟧ an hour for reading."],
  [null,"The figure out front is a stone lion."],
  [null,"Look up at the stars."],
  [null,"An extra take off the second reel helped the editor."],
  [null,"Bring up the staircase two boxes of books."],
  [null,"If you turn down the street, the shop is on your left."],
  [null,"The note you take off the notice board belongs to Jo."],
  [null,"They look, up near the roof, for birds."],
  [null,"He did not give anything to the worker up the ladder."],
];
export const phraseCases = phrases.map(([lemma, text],index) =>
  ({id:`phrase-${index+1}`, ...marked(text), lemma, language:"en"}));

const natural = [
  ["alice","calibration","bank","sitting by her sister on the ⟦bank⟧","bank","NOUN","河岸"],
  ["alice","calibration","daisy-chain","making a ⟦daisy-chain⟧ would be worth the trouble","daisy-chain","NOUN","雏菊花环"],
  ["alice","calibration","rabbit-hole","The ⟦rabbit-hole⟧ went straight on like a tunnel","rabbit-hole","NOUN","兔子洞"],
  ["alice","calibration","passage","it led into a small ⟦passage⟧","passage","NOUN","通道"],
  ["dorian","heldout","studio","The ⟦studio⟧ was filled with the rich odour of roses","studio","NOUN","画室"],
  ["dorian","heldout","easel","clamped to an upright ⟦easel⟧","easel","NOUN","画架"],
  ["dorian","heldout","sitter","The ⟦sitter⟧ is merely the accident","sitter","NOUN","画像模特"],
  ["dorian","heldout","exhibit","Then why won’t you ⟦exhibit⟧ his portrait?","exhibit","VERB","展出"],
];
const books = {
  alice:["Lewis Carroll","Alice’s Adventures in Wonderland","https://www.gutenberg.org/ebooks/11"],
  dorian:["Oscar Wilde","The Picture of Dorian Gray","https://www.gutenberg.org/ebooks/174"],
};
export const naturalCases = natural.map(([book,split,family,text,lemma,pos,learner],i) =>
  ({id:`natural-${i+1}`,book,split,family,...marked(text),lemma,pos,learner,language:"en",
    provenance:books[book]}));

// The second record is an independent occurrence of the same spelling and sentence.
export const demo = [
  {label:"issue · 名词",text:"The tenant raised the ⟦issue⟧ of rising rent at the meeting.", original:"issue-1"},
  {label:"issue · 动词",text:"The agency will ⟦issue⟧ a warning if the river rises again.", original:"issue-4"},
  {label:"同句两个 record",text:"To ⟦record⟧ the payment, Ken opened the old paper ⟦record⟧.", original:"record-1"},
  {label:"leaves · 两种词形",text:"The last train ⟦leaves⟧ the station at midnight.", original:"leaves-4"},
  {label:"crane · 同词性多义",text:"A ⟦crane⟧ waded quietly through the shallow marsh.", original:"crane-4"},
  {label:"draft · 细义核查",text:"The editor returned a ⟦draft⟧ of the article covered in notes.", original:"draft-1"},
  {label:"found · 两个词头",text:"The graduates plan to ⟦found⟧ an independent school.", original:"found-4"},
  {label:"bank · 来源候选",text:"The bank restored the path beside the river ⟦bank⟧.", original:"bank-4"},
  {label:"run · 长词条",text:"Without a manager, she had to ⟦run⟧ the shop herself.", original:"run-4"},
  {label:"页底与跨行",text:"The editor set the draft beside a record.\nThen she opened a dictionary, wrote a note, and looked up the issue again.\nThe last line has ⟦leaves⟧ and a word that can wrap: ⟦well-stocked⟧.", bottom:true},
  {label:"受保护题面",text:"The agency will ⟦issue⟧ a warning.", permission:"question"},
  {label:"回想阶段",text:"A cold ⟦draft⟧ blew through the window.", permission:"recall"},
  {label:"已复核导入示例",text:"The train ⟦leaves⟧ at midnight.", permission:"revealed", example:true},
  {label:"非英语回退",text:"彼は⟦辞書⟧を開いた。", language:"ja"},
].map((row,index) => ({...row, id:`demo-${index+1}`, ...marked(row.text), language:row.language||"en"}));
