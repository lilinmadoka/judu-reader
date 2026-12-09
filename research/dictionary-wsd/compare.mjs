const element=id=>document.getElementById(id);
const demo=await (await fetch("/wsd-assets/demo.json")).json();
const workerPath=new URL("/wsd-assets/worker.bundle.js",location.href);
if(new URL(location.href).searchParams.has("missing-model")) workerPath.searchParams.set("missing-model","1");
const worker=new Worker(workerPath,{type:"module"});
const byId=new Map(demo.map(row=>[row.id,row]));
let sequence=0, selection=0;
const requests=new Map();
const latestByKind=new Map();
const audit={applied:[],ignored:0,signals:[]};
window.wsdAudit=audit;

function list(id,items){
  element(id).replaceChildren(...items.map(item=>{
    const li=document.createElement("li");
    li.textContent=Array.isArray(item)?item.join(" · "):item;
    return li;
  }));
}
function send(kind,row){
  const id=++sequence;
  requests.set(id,{kind,row,selection,at:performance.now()});
  latestByKind.set(kind,id);
  worker.postMessage({id,kind,sentence:row.sentence,spans:row.spans,marked:row.marked,candidates:row.candidates});
}
worker.onmessage=({data:{id,data,error}})=>{
  const request=requests.get(id);
  requests.delete(id);
  if(!request) return;
  audit.signals.push({id,kind:request.kind,caseId:request.row.id,wallMs:performance.now()-request.at,data,error});
  if(request.selection!==selection || latestByKind.get(request.kind)!==id){audit.ignored++;return;}
  audit.applied.push({id,kind:request.kind,caseId:request.row.id});
  if(request.kind==="pos"){
    element("position").textContent=error||[(data.aligned?"词位对齐":"词位待确认"),data.lemma||"未知",data.pos||"未知"].join(" · ");
  }else{
    element("state").textContent=error||"已在 Worker 完成 WASM 推理。以下为研究排序。";
    if(data) list("ranking",data.scores.slice(0,2).map(([key])=>request.row.candidates.find(item=>item.id===key)?.gloss||key));
  }
};
worker.onerror=event=>{element("state").textContent=event.message||"本地 Worker 无法启动。";};
function select(id){
  const row=byId.get(id);
  selection++;
  element("case").value=id;
  const sentence=element("sentence");
  sentence.replaceChildren();
  let cursor=0;
  for(const [start,end] of row.spans){
    sentence.append(row.sentence.slice(cursor,start));
    const mark=document.createElement("mark");
    mark.textContent=row.sentence.slice(start,end);
    sentence.append(mark);
    cursor=end;
  }
  sentence.append(row.sentence.slice(cursor));
  list("dictionary",row.legacy.peek.length?row.legacy.peek:["本地词表暂无收录"]);
  list("ranking",[]);
  element("position").textContent="正在分析";
  element("decision").textContent="可靠性尚未通过验收，保留常用候选。";
  element("state").textContent="可选实验，词典已可使用。";
  send("pos",row);
}
for(const row of demo) element("case").add(new Option(row.sentence,row.id));
element("case").onchange=event=>select(event.target.value);
element("model").onclick=()=>{
  element("state").textContent="正在计算，可切换测试句。";
  send("model",byId.get(element("case").value));
};
select(demo[0].id);
