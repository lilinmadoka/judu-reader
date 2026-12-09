"""Join measured ranks to held-out annotations and export compact public results."""
import argparse
from collections import Counter
import csv
import json
import math
from pathlib import Path
import platform
import subprocess


def read(work,name):
    return json.loads((work/name).read_text(encoding="utf-8"))


def dump(work,name,data):
    (work/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")


def quantile(values,p=.95):
    return sorted(values)[math.ceil(len(values)*p)-1] if values else None


def timings(values):
    return {"n":len(values),"p50":quantile(values,.5),"p95":quantile(values)}


def stats(n,k):
    if not n:
        return dict(n=0,k=0,rate=None,ci95=None)
    p=k/n
    z=1.96
    d=1+z*z/n
    m=(p+z*z/(2*n))/d
    r=z*math.sqrt((p*(1-p)+z*z/(4*n))/n)/d
    return dict(n=n,k=k,rate=p,ci95=[max(0,m-r),min(1,m+r)])


def accuracy(rows, test):
    return stats(len(rows),sum(test(row) for row in rows))


def accepts(scores,threshold):
    return bool(threshold is not None and len(scores)>1 and scores[0][0]!="__none__" and
                scores[0][1]-scores[1][1]>=threshold)


def evaluate(rows,measure):
    ranks={key:entry["scores"] for key,entry in measure["predictions"].items()}
    get=lambda row:ranks.get(row["id"],[])
    ok=lambda row,k:any(c[0] in row["gold"].get("accepted",[]) for c in get(row)[:k])
    calibration=[row for row in rows if row["split"]=="calibration"]
    final=[row for row in rows if row["split"]=="test"]
    known=[row for row in final if row["gold"]["definition"]]
    mapped=[row for row in known if row["gold"]["accepted"]]
    unclear=[row for row in final if not row["gold"]["definition"]]
    thresholds=(0,.25,.5,1,1.5,2,3,4)
    def curve(dataset):
        out=[]
        for t in thresholds:
            filtered=[row for row in dataset if accepts(get(row),t)]
            out.append({"threshold":t,"coverage":stats(len(dataset),len(filtered)),
                "precision":accuracy(filtered,lambda row:ok(row,1))})
        return out
    cal=curve(calibration)
    candidates=[rule for rule in cal if rule["precision"]["n"]>=10 and rule["precision"]["rate"]>=.95]
    best=max(candidates,key=lambda rule:rule["coverage"]["k"],default={}).get("threshold")
    decision=[row for row in final if accepts(get(row),best)]
    measured={key:value["ms"] for key,value in measure["predictions"].items()}
    categorized={}
    for category in sorted({row["category"] for row in final}):
        subset=[row for row in mapped if row["category"]==category]
        categorized[category]=accuracy(subset,lambda row:ok(row,1))
    return dict(compared=len(mapped),scores=len(ranks),errors=measure["errors"],top1=accuracy(mapped,lambda row:ok(row,1)),
        top3=accuracy(mapped,lambda row:ok(row,3)),endToEndTop1=accuracy(known,lambda row:ok(row,1)),
        byCategory=categorized,calibrationCurve=cal,testCurve=curve(mapped),
        policy={"threshold":best,"coverage":stats(len(final),len(decision)),
                "accuracy":accuracy(decision,lambda row:ok(row,1)),
                "clearCorrect":sum(ok(row,1) and accepts(get(row),best) for row in known),
                "rejectUnclear":accuracy(unclear,lambda row:not accepts(get(row),best))},
        rejectedByModel=accuracy(final,lambda row:bool(get(row)) and get(row)[0][0]=="__none__"),
        initMs=measure["initializationMs"],firstMs=next(iter(measured.values()),None),
        cpuLatencyMs=timings([measured[row["id"]] for row in final if row["id"] in measured]),
        maxRssBytes=measure["maxRssBytes"],assets=measure["assetBytes"])


def browser_summary(raw, qint):
    signals=raw["evidence"]["signals"]
    models=[row for row in signals if row["kind"]=="model"]
    good=[row for row in models if "data" in row]
    if good:
        compared=[row for row in good if row["caseId"] in qint["predictions"]]
        deltas=[]
        same=0
        for row in compared:
            other=qint["predictions"][row["caseId"]]["scores"]
            scores=row["data"]["scores"]
            same+=scores[0][0]==other[0][0]
            scores=dict(scores)
            deltas.extend(abs(value-scores[sense]) for sense,value in other)
        parity={"requests":len(compared),"sameTop1":same,"maxScoreDelta":max(deltas,default=None)}
    else:
        parity=None
    return {
        "browser":raw["browser"],"coldAppDomInteractiveMs":raw["coldAppDomInteractiveMs"],
        "appLongTasksMs":raw["appLongTasksMs"],"workerAppLongTasksMs":raw["workerAppLongTasksMs"],
        "lookupLogicMs":timings([row["logicMs"] for row in raw["lookup"]]),
        "lookupFrameMs":timings([row["frameMs"] for row in raw["lookup"]]),
        "browserWinkCold":raw["initialBrowser"],
        "candidateWasmCold":{k:v for k,v in good[0]["data"].items() if k!="scores"} if good else None,
        "candidateWasmColdWallMs":good[0]["wallMs"] if good else None,
        "candidateWasmWarmMs":timings([row["data"]["computeMs"] for row in good[1:]]),
        "candidateWasmWarmWallMs":timings([row["wallMs"] for row in good[1:]]),
        "candidateWasmOfflineSuccess":sum("data" in row for row in models[1:-1]) if good else 0,
        "errors":[row.get("error") for row in models if row.get("error")],
        "ignoredDuringFastSwitch":raw["staleResponsesInFastSwitch"],"requestOutsideLoopbackCount":len(raw["requestsOutsideLoopback"]),
        "coldModelUnavailableFallback":raw["coldModelUnavailableFallback"],
        "mainRendererUsedHeapBytes":raw["mainRendererUsedHeapBytes"],
        "apiWebGPUAvailable":raw["declaredWebGPU"],"parity":parity,
    }


def environment():
    result = {
        "cpu": platform.processor() or platform.machine(),
        "os": platform.platform(),
        "python": platform.python_version(),
        "baselineCommit": "534b3ceacad2cede9d37298415e5a725337934c4",
    }
    if platform.system() == "Darwin":
        result["cpu"] = subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"], text=True).strip()
        memory = subprocess.check_output(["sysctl", "-n", "hw.memsize"], text=True)
        result["memoryGiB"] = int(memory) / 1024**3
    return result


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("scratch",type=Path)
    p.add_argument("out",type=Path)
    args=p.parse_args()
    work=args.scratch
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    rows=read(work,"predictions.json")
    models={name:read(work,name+".json") for name in ("reranker-fp32","reranker-int8","specialized")}
    evals={name:evaluate(rows,measure) for name,measure in models.items()}
    baseline=read(work,"benchmark.json")
    browser=browser_summary(read(work,"browser-results.json"),models["reranker-int8"])
    result={"resources":read(work,"resource-stats.json"),"baselines":baseline,"models":evals,
        "browser":browser,"environment":environment()}
    dump(out,"summary.json",result)
    inv=read(work,"inventory.json")
    mapping=[]
    for row in rows:
        if row["id"] not in {"bank-1","bank-4","issue-1","issue-4","run-1","run-4","crane-1","crane-4","draft-1","draft-4",
                             "bass-1","bass-4","port-1","port-4","turn-down-3","ground-2"}:
            continue
        g=row["gold"]
        accept=[s for s in row["candidates"] if s["id"] in g.get("accepted",[])]
        mapping.append({"id":row["id"],"learner":g["gloss"],"keywordProxy":g["keyword"],"ecdictFirst":row["legacy"]["first"],
            "candidates":[{"sense":s["id"],"synset":s["synset"],"ili":s["ili"],
                "cowSynset":inv["alignment"].get(s["synset"],{}).get("synset"),
                "cowTerms":inv["alignment"].get(s["synset"],{}).get("terms",[])} for s in accept]})
    dump(out,"bilingual-sample.json",mapping)
    cases=[]
    for row in rows:
        key=row["id"]
        m={name:measure["predictions"].get(key,{}).get("scores",[])[:3] for name,measure in models.items()}
        cases.append({k:row[k] for k in ["id","split","family","category","surface","spans"]}|{
            "goldIds":row["gold"].get("accepted",[]),"provisionalGold":row["gold"]["gloss"],"wink":row["wink"],
            "legacyFirst":row["legacy"]["first"],"baseline":{k:v[:3] for k,v in row["sorted"].items()},
            "neural":m,"candidateCount":len(row["candidates"]),"currentRule":row["legacy"]["rule"],
        })
    dump(out,"cases.json",cases)
    with (out/"accuracy-coverage.csv").open("w",encoding="utf-8",newline="") as handle:
        writer=csv.writer(handle, lineterminator="\n")
        writer.writerow(["method","split","threshold","accepted","total","correct","coverage","precision","precision_ci95_low","precision_ci95_high"])
        patterns=[("gloss","calibration",baseline["calibrationCurve"]),("gloss","test_mapped",baseline["finalCurve"])]
        for name,model in evals.items():
            patterns.extend([(name,"calibration",model["calibrationCurve"]),(name,"test_mapped",model["testCurve"])])
        for name,split,curve in patterns:
            for row in curve:
                coverage,precision=row["coverage"],row["precision"]
                writer.writerow([name,split,json.dumps(row["threshold"]),coverage["k"],coverage["n"],precision["k"],
                    coverage["rate"],precision["rate"],*(precision["ci95"] or [None,None])])
    print(json.dumps({name:{k:v[k] for k in ("top1","endToEndTop1","policy","cpuLatencyMs")} for name,v in evals.items()},ensure_ascii=False))


if __name__=="__main__":
    main()
