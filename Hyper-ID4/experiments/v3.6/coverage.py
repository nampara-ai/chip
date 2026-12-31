from collections import Counter,defaultdict
import json
from pathlib import Path
import sys

from arena import cases
from freeze import HERE, PIN, verify, sha
from predictions import ROMS, EXACT, require

ORDER=["blind","challenge","stride_roms","known"]


def ledger(root):
    pin=verify()
    require(sha(PIN)==json.loads((HERE/"seeds.json").read_text())["manifest"],"seed binding")
    require(sha(HERE/"blind.json")=="d33b2e477cde5a708004dc9c5b5e2152a22118ff278d8f69d741eceeab33ac4a","blind digest")
    source={row["name"]:(suite,i,row) for suite,i,row in cases(ORDER)}
    require(len(source)==124,"missing image")
    release={}
    for mode,files in [("release",["blind","challenge","known-stride"]),("audit",["audit"]),("sanitize",["sanitize"])]:
        seen=set()
        for file in files:
            records=[json.loads(line) for line in (root/(file+".jsonl")).read_text().splitlines()]
            for r in records:
                k=r["name"]
                require(k not in seen and "failure" not in r,k)
                seen.add(k)
                suite,i,rom=source[k]
                require((r["cpu"],r["suite"],r["index"],r["mode"],r["audit"],r["hex"],r["family"])==
                        (pin["commit"],suite,i,mode,int(mode!="release"),rom["hex"],rom["family"]),k)
                require(r["comparisons"]==r["splits"]==2*(4096+8192+1+1000003//32749) and
                        r["steps"]>5000000 and 0<=r["edge"]<=r["debit"]<=1000003,k)
                require(r["continuity"]==(36 if r["debit"]>=1000003*99//100 else 0) and
                        r["orbit"] in (0,128),k)
                if suite=="known":
                    require((k in EXACT)==bool(r["debit"]),k)
                copy={x:y for x,y in r.items() if x not in ("mode","audit")}
                if mode=="release":
                    release[k]=copy
                else:
                    require(release[k]==copy,(mode,k))
        require(seen==set(source),mode)
    return release


def summarize(data):
    for group in ORDER+["unseen","all"]:
        selected=[v for v in data.values() if v["suite"]==group or group=="all" or
                  (group=="unseen" and v["suite"]!="known")]
        values={k:sum(v[k] for v in selected) for k in
                ("comparisons","splits","steps","accelerated_calls","orbit","continuity")}
        print(group,len(selected),"credited",sum(bool(v["debit"]) for v in selected),
              "at_least_99_percent",sum(v["debit"]>=990003 for v in selected),
              "full_orbit_references",sum(bool(v["orbit"]) for v in selected),values)
    for suite in ORDER:
        groups=defaultdict(list)
        for r in data.values():
            if r["suite"]==suite:
                groups[r["family"]].append(r)
        for name,rows in groups.items():
            print(suite,name,sum(bool(r["debit"]) for r in rows),"/",len(rows),
                  "plans",dict(Counter(v for r in rows for v in r["plans"].values())))
    print("All counts per pass. Release, audited and sanitized builds agree.")


if __name__=="__main__":
    summarize(ledger(Path(sys.argv[1])))
