from collections import Counter
import json
from pathlib import Path
import sys
from panel import Orbit,edit,need,encode


def scenario(g,n):
    frames=[]
    state=g["start"]
    for i in range(16):
        s=edit(state,"live",i,g["order"],g["passive"],[])
        r=Orbit(g["board"],s,g["order"],Counter()).answer("measure",n)
        need(r["rounds"]==n and r["partial"]==0 and r["hits"]==["0"])
        state=r["states"][0]
        frames.append(dict(input=s,expected=r))
    for count in (1,16):
        yield dict(g,id=g["id"]+f".{n}.{count}",target=n,uses=count,frames=frames[:count])


if __name__=="__main__":
    known=json.loads(Path(sys.argv[1]).read_text())
    print(encode([b for g in known if g["track"]=="live" for n in (1,8,64,512,4096) for b in scenario(g,n)]).decode())
