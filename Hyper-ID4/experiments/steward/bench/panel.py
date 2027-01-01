from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/"weave/bench"))
from inputs import collect,edit,need,Orbit,key,encode


def churn(item):
    board,start,d,order=(item[k] for k in ("board","start","passive","order"))
    current=start
    frames=[]
    saved=[]
    horizon=int(item["target"])
    for i in range(18):
        if i in (3,4,5,15,16,17):
            state=saved[i%3]
        else:
            state=edit(current,"pressure",i,order,d,saved)
            state["ram"][order[0]]=len(saved)-1
        result=Orbit(board,state,order,Counter()).answer("measure",horizon)
        current=result["states"][0]
        need(result["hits"]==["0"] and result["rounds"]==horizon and result["partial"]==0)
        for k in ("rounds","elapsed"):
            result[k]=str(result[k])
        result["counts"]=list(map(str,result["counts"]))
        frames.append(dict(input=state,expected=result))
    need(frames[:3]==frames[3:6]==frames[-3:])
    need(len({key(r["input"]) for r in frames})==len({s["ram"][d] for s in saved})==12)
    return dict(item,id=item["id"].rsplit(".",1)[0]+".churn",track="churn",distinct=12,frames=frames)


if __name__=="__main__":
    known=collect()
    extra=[churn(g) for g in known if g["track"]=="pressure"]
    need(len(extra)==8)
    print(encode(known+extra).decode())
