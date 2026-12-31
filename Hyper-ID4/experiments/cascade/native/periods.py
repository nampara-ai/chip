import json
import sys

def require(ok):
    if not ok:
        raise ValueError("period discrepancy")

def limbs(a,b):
    return a+b*(1<<64)

def certify(stream,index):
    def row():
        return list(map(int,next(stream).split()))
    entry,regs,n,d,m,publish=row()
    require(n==16 and m==16 and not publish)
    for _ in range(1+d+m):
        next(stream)
    count=1<<64
    visits=[]
    clocks=0
    emits=[]
    for k in range(n):
        _,digit=row()
        rows=[row() for _ in range(16)]
        seen=set()
        v=0
        for _ in range(16):
            seen.add(v)
            require(rows[v][5:]==[int(i==k) for i in range(m)])
            v=rows[v][0]
        require(len(seen)==16 and v==0 and count%16==0)
        visits.append(count)
        turns=count//16
        clocks+=turns*sum(r[2] for r in rows)
        e=sum(r[1] for r in rows)
        require(e%2==1 if k+1<n else e==0)
        emits.append(e)
        count=turns*e
    start=row()
    require(start[0]==entry and (start[1]&65520)==(regs&65520))
    for k in range(65):
        s=row()
        require((s[5]==start[3])==(k==64))
    require(clocks==limbs(*s[:2]))
    require(visits==[limbs(a,b) for a,b in zip(s[6::2],s[7::2])])
    for _ in range(row()[0]):
        _,_,number=row()
        for _ in range(number):
            next(stream)
    return {"case":index,"emissions_per_cycle":emits,"rounds":str(visits[0]),"elapsed":str(clocks),
            "visits":list(map(str,visits)),"initial_ram":hex(start[3]),"end_ram":hex(s[5])}

if __name__=="__main__":
    with open(sys.argv[1],encoding="utf8") as stream:
        size=int(next(stream))
        require(size==6)
        result=[certify(stream,i) for i in range(size)]
        require(not stream.read().strip())
    print(json.dumps(result,indent=2))
