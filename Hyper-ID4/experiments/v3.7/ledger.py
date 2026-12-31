from collections import Counter
import json
from arena import cases, MODES
from freeze import HERE, verify, sha

GROUPS={"regression":["known","blind","challenge","stride_roms"],"fresh":["unseen","variants"],"secondary":["domain"]}

def read(name):
    return list(map(json.loads,(HERE/"results"/(name+".jsonl")).read_text().splitlines()))

def check(ok,item):
    if not ok:raise ValueError(item)

def main():
    pin=verify()
    items=list(cases(sum(GROUPS.values(),[])))
    check(len(items)==186 and len({bytes.fromhex(x['hex']).ljust(256,b'\0') for s,i,x in items})==186,'fixtures')
    raw={}
    for mode in MODES:
        rows=[]
        for name,sub in GROUPS.items():
            part=read(name+"-"+mode)
            check([r["suite"] for r in part]==[s for s,i,x in items if s in sub],name)
            rows.extend(part)
        for r,(s,i,x) in zip(rows,items,strict=True):
            key=x["name"]
            check((r["suite"],r["index"],r["mode"],r["cpu"],r["audit"])==(s,i,mode,pin["commit"],int(mode!="release")),key)
            check("failure" not in r and all(r[k]==x[k] for k in ("name","hex","family")),key)
            check(r["comparisons"]==r["splits"]==24638 and r["steps"]>=1000003,key)
            check(0<=r["edge"]<=r["debit"]<=1000003 and (not r["debit"] or r["accelerated_calls"]>0),key)
            check(r["continuity"]==36*(r["debit"]>=990002) and r["orbit"] in (0,128),key)
        clean=[{k:v for k,v in r.items() if k not in ("mode","audit")} for r in rows]
        if raw:check(clean==raw["release"],mode+" divergence")
        raw[mode]=clean
    print("Three matching modes at",pin["commit"])
    print("Per mode, native and exact combined")
    for suite in dict.fromkeys([s for s,i,x in items]+["all"]):
        rr=[r for r in raw["release"] if suite in (r["suite"],"all")]
        credited=[r for r in rr if r["debit"]]
        print(suite,len(rr),'credit',len(credited),'stream',sum('stream' in r['plans'].values() for r in credited),
              *(f"{k}={sum(r[k] for r in rr)}" for k in ("comparisons","splits","steps","continuity","orbit")))
        if suite in ("unseen","variants","domain"):
            for r in credited:print(" ",r["name"],r["family"],r["debit"],r["edge"],r["plans"])
    for mode in MODES:
        rows=read("oracle."+mode)
        check({r['name'] for r in rows}=={'ripple32','classify32','scan32'} and len(rows)==3,mode)
        for r in rows:
            check(r["commit"]==pin["commit"] and r['mode']==mode and len(r["binary"])==64 and r["binary"]==rows[0]["binary"],mode)
            check(all(sha(HERE.parents[1]/p)==h for p,h in r["inputs"].items()),mode+" input")
        print(mode,"reverse oracle",*(f"{k}={sum(r[k] for r in rows)}" for k in
              ("calls","splits","scalar_endpoints","scalar_steps","guard_checks")))
    muts=read("oracle.mutations")
    check(len(muts)==12 and all(r["commit"]==pin["commit"] and r["diagnosis"] for r in muts),"faults")
    print("Deliberate faults",len(muts),dict(Counter(r["diagnosis"] for r in muts)))
    rows=read("long_check")
    check([r["name"] for r in rows]==[r["name"] for r in raw["release"] if r["suite"]=="variants" and r["debit"]],"variants")
    check(all(r["endpoints"]==1025 and r["index"]==1<<(r["width"]-9) for r in rows),"payload")
    print("Variant long stops",sum(r["endpoints"] for r in rows))
    domain=read("domain_verify")
    expect={r["name"] for r in raw["release"] if r["suite"]=="domain" and r["debit"]}
    check(Counter(r["name"] for r in domain)==Counter({k:4 for k in expect}),"domain")
    for r in domain:
        check(r["ok"] and r["actual"]==r["expected"] and 0<=r["tail"]<r["price"] and
              r["skipped"]>0 and r["skipped"]+r["jit_cycles"]==r["cycles"],r["name"])
    print("Domain long stops",len(domain),"at header",sum(not r['tail'] for r in domain))
    rows=read("circuit")
    check(len(rows)==16 and {r["name"] for r in rows}=={x["name"] for s,i,x in items if s=="known"},"circuit")
    for r in rows:
        path=(HERE/"results" if r["source"]=="new" else HERE.parent/"v3.6/results")/"circuit"/(r["name"]+".jsonl")
        check(sha(path)==r["sha256"] and r["peak_kcl"]<=5e-13,r["name"])
    print("MNA stops",sum(r["cycles"] for r in rows),"credited",sum(r["charged"] for r in rows),
          "new",sum(r["cycles"] for r in rows if r["source"]=="new"))

if __name__=="__main__":main()
