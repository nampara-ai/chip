import os
from pathlib import Path
import subprocess
import sys

root=Path(sys.argv[1])
env=dict(os.environ,ASAN_OPTIONS="detect_leaks=0")


def verify(args,packet,bad=False):
    result=subprocess.run(args,input=packet.encode(),capture_output=True,env=env)
    if result.returncode!=int(bad) or result.stderr!=(b"mismatch 0 0 0\n" if bad else b""):
        raise ValueError(args,packet[-100:],result.returncode,result.stderr[:400])


def arithmetic(binary):
    limit=1<<1088
    top=(1<<32)-1
    cases=[]
    for i in range(1,34):
        for delta in (-1,0,1):
            x=(1<<(32*i))+delta
            for offset in (0,1,top):
                for period in (1,7,131072,top):
                    q,r=divmod(x-offset,period)
                    for factor,bias in [(0,top),(1,0),(top,top)]:
                        y=q*factor+bias
                        if y<limit:
                            cases.append(f"{x} {offset} {period} {factor} {bias} {r} {y}")
    cases.extend(["0 0 1 0 0 0 0",f"{limit-1} 0 1 1 0 0 {limit-1}"])
    args=[binary,"arithmetic"]
    verify(args,str(len(cases))+"\n"+"\n".join(cases)+"\n")
    broken=[f"{limit-1} 0 1 1 1 0 0",f"{limit} 0 1 1 0 0 0",
            "0 1 1 1 0 0 0","9 0 0 1 0 0 9","15 3 5 2 0 3 4",
            "15 3 5 2 0 2 5","-1 0 1 0 0 0 0","1z 0 1 1 0 0 1"]
    for line in broken:
        verify(args,"1\n"+line+"\n",True)
    print(binary.name,len(cases),"integer controls and",len(broken),"rejections")


def pair(f):
    start=f.readline()
    wires,inputs,*rest=map(int,start.split())
    setup="1\n"+start+"".join(f.readline() for _ in range(64+wires+inputs))+"1\n1\n"
    replies=[]
    for _ in range(int(f.readline())):
        replies.extend([list(map(int,f.readline().split())) for _ in range(int(f.readline()))])
    return setup,replies


def damage(binary):
    count=0
    with (root/"records").open() as f:
        if int(f.readline())!=64:
            raise ValueError("board count")
        quiet,public=pair(f),pair(f)
    for (setup,rows),kind in [(quiet,0),(quiet,1),(quiet,2),(quiet,3),(public,3)]:
        data=next(x for x in rows if x[1]==kind and (0<x[2]<=24 if kind<2 else x[2]>=1<<1024))
        if bool(data[7])!=(rows is public[1]):
            raise ValueError("public control")
        def send(values,bad):
            verify([binary],setup+" ".join(map(str,values))+"\n",bad)
        send(data,False)
        for i in range(3,len(data)):
            bits=range({3:8,4:16,5:4,6:64}[i]) if i<=6 else [0,63] if i==7 else [0]
            if kind>=2 and (i in (8,9) or i>=11):
                bits=[0,1024]
            for bit in bits:
                damaged=data.copy()
                damaged[i]^=1<<bit
                send(damaged,True)
                count+=1
    print(binary.name,count,"individually damaged endpoint fields rejected")


for binary in [root/"release",root/"audit"]:
    arithmetic(binary)
    damage(binary)
