import winkNLP from "wink-nlp";
import webModel from "wink-eng-lite-web-model";
import {Tokenizer} from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web/wasm";

let wink, model, queue=Promise.resolve();
const clock=()=>performance.now();
const assets=new URL("/wsd-assets/",self.location);
const modelFile=new URL(self.location.href).searchParams.has("missing-model") ? "missing-model.onnx" : "model_qint8_arm64.onnx";
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL("ort/",assets).href;

function spanOf(sentence,spans){
  const t=clock(), cold=!wink;
  wink??=winkNLP(webModel);
  const initialized=clock();
  const tokens=wink.readDoc(sentence).tokens();
  const words=tokens.out(wink.its.value), lemmas=tokens.out(wink.its.lemma), parts=tokens.out(wink.its.pos);
  let next=0;
  const hits=[];
  for(let i=0;i<words.length;i++){
    const start=sentence.indexOf(words[i],next);
    if(start<0) return {aligned:false};
    next=start+words[i].length;
    if(spans.some(([a,b])=>a<=start&&next<=b)) hits.push({start,end:next,lemma:lemmas[i],pos:parts[i]});
  }
  return {aligned:spans.every(([a,b])=>hits.some(x=>x.start===a)&&hits.some(x=>x.end===b)),
    lemma:hits.map(x=>x.lemma).join(" "),pos:hits[0]?.pos,initMs:cold?initialized-t:0,computeMs:clock()-initialized};
}
const read=async name=>{
  const response=await fetch(new URL(name,assets));
  if(!response.ok) throw Error("Missing local research asset "+name);
  return response.json();
};
const load=async()=>{
  const t=clock();
  const [vocab,config,head,session]=await Promise.all([
    read("tokenizer.json"),read("tokenizer_config.json"), read("head.json"),
    ort.InferenceSession.create(new URL(modelFile,assets).href,{executionProviders:["wasm"]}),
  ]);
  return {tokenizer:new Tokenizer(vocab,config),session,head,initMs:clock()-t};
};
function gelu(x){
  const ax=Math.abs(x)/Math.SQRT2, k=1/(1+.3275911*ax);
  const poly=(((((1.061405429*k-1.453152027)*k+1.421413741)*k-.284496736)*k+.254829592)*k);
  const erf=Math.sign(x)*(1-poly*Math.exp(-ax*ax));
  return .5*x*(1+erf);
}
function score(data,offset,head){
  const size=head.normWeight.length;
  const state=new Float64Array(size);
  for(let i=0;i<size;i++){
    let dot=0;
    for(let j=0;j<size;j++) dot+=head.dense[i*size+j]*data[offset+j];
    state[i]=gelu(dot);
  }
  let mean=0, variance=0;
  for(const value of state) mean+=value/size;
  for(const value of state) variance+=(value-mean)**2/size;
  const scale=1/Math.sqrt(variance+1e-5);
  let output=head.scoreBias;
  for(let i=0;i<size;i++) output+=(((state[i]-mean)*scale)*head.normWeight[i]+head.normBias[i])*head.scoreWeight[i];
  return output;
}
async function rerank(marked,candidates){
  const cold=!model;
  model??=load().catch(error=>{model=undefined;throw error});
  const {tokenizer,session,head,initMs}=await model;
  const t=clock(), scores=[];
  for(let offset=0;offset<candidates.length;offset+=12){
    const batch=candidates.slice(offset,offset+12);
    const encodings=batch.map(row=>tokenizer.encode(marked,{text_pair:row.gloss,add_special_tokens:true}).ids);
    const width=Math.max(...encodings.map(row=>row.length));
    if(width>2048) throw Error("Prompt exceeds study limit");
    const ids=new BigInt64Array(width*batch.length).fill(BigInt(tokenizer.token_to_id("[PAD]")));
    const mask=new BigInt64Array(ids.length);
    for(let i=0;i<encodings.length;i++) for(let k=0;k<encodings[i].length;k++){
      ids[i*width+k]=BigInt(encodings[i][k]);mask[i*width+k]=1n;
    }
    const dims=[batch.length,width];
    const scoreInputs={input_ids:new ort.Tensor("int64",ids,dims),attention_mask:new ort.Tensor("int64",mask,dims)};
    const prediction=await session.run(scoreInputs);
    const last=prediction[session.outputNames[0]];
    for(let i=0;i<batch.length;i++) scores.push([batch[i].id,score(last.data,i*width*last.dims.at(-1),head)]);
  }
  scores.sort((a,b)=>b[1]-a[1]);
  return {scores,initMs:cold?initMs:0,computeMs:clock()-t,backend:"wasm",threads:1};
}
self.onmessage=event=>{
  const {id,kind,sentence,spans,marked,candidates}=event.data;
  queue=queue.then(async()=>{
    try{
      const data=kind==="model"?await rerank(marked,candidates):spanOf(sentence,spans);
      self.postMessage({id,data});
    }catch(error){self.postMessage({id,error:String(error.message).slice(0,250)});}
  });
};
