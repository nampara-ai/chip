from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import study

root=Path(__file__).resolve().parent
evidence=json.loads((root/"results.json").read_text())
settings={
    "tight":dict(roots=4,slots=52),
    "slots":dict(roots=4,slots=4096),
    "roots":dict(roots=16,slots=52),
    "room":dict(roots=16,slots=4096)
}
options={f"{limit}.{policy}.{norm}":dict(**size,project=project,adaptive=adaptive)
         for limit,size in settings.items() for policy,adaptive in [("adaptive",True),("fixed",False)]
         for norm,project in [("plain",False),("projected",True)]}
count={k:Counter() for k in options}
checks=[]
for (item,paths,meta),prior in zip(study.build(evidence["seed"],Counter()),evidence["records"],strict=True):
    study.need(sha256(study.encode(item)).hexdigest()==prior["inputs"])
    queries=item["plans"][0]["queries"]
    item["plans"]=[dict(options=o,queries=queries) for o in options.values()]
    replies=study.execute(item)
    study.need(sha256(study.encode([replies[j] for j in [1,0,2]])).hexdigest()==prior["answers"])
    for key,rows in zip(options,replies,strict=True):
        old={}
        for r,baseline in zip(rows,replies[1],strict=True):
            study.need(r["reply"]==baseline["reply"])
            old=study.graph(r,old,options[key])
            c=count[key]
            c["queries"]+=1
            for f in ["built","joined","evicted","searches","restored"]:
                c[f]+=r[f]
            c[r["admission"]]+=1
            c["sum_slots"]+=sum(x["slots"] for x in old.values())
    checks.append(sha256(study.encode(replies)).hexdigest())
for key,plan in [("tight.adaptive.plain","unprojected"),("tight.fixed.plain","fixed"),("tight.adaptive.projected","auto")]:
    for field in ["built","joined","evicted","searches","restored"]:
        study.need(count[key][field]==evidence["tracks"][plan][field])
study.need(all(c["queries"]==11968 for c in count.values()))
print(json.dumps(dict(options=options,totals=count,commits=checks),sort_keys=True,indent=2))
