from pathlib import Path
import os
import subprocess
import sys

root=Path(sys.argv[1])
env=dict(os.environ,ASAN_OPTIONS="detect_leaks=0")


def run(args,payload,failure=None):
    q=subprocess.run(args,input=payload.encode(),capture_output=True,env=env)
    if q.returncode!=int(failure is not None) or q.stderr.decode()!=(failure or ""):
        raise ValueError(args,q.returncode,q.stderr[:400],failure)


def arithmetic():
    base=10**9
    top=base**40
    cases=[]
    for i in range(1,40):
        for x in [base**i-1,base**i,base**i+1]:
            for a in [0,1,base-1]:
                for p in [1,7,256,1024*256,base-1]:
                    q,r=divmod(x-a,p)
                    for factor,bias in [(1,0),(base-1,base-1)]:
                        cases.append(f"{x} {a} {p} {factor} {bias} {r} {q*factor+bias}")
    cases.append(f"{top-1} 0 1 1 0 0 {top-1}")
    cases.append(f"{1<<1024} 0 1 1 0 0 {1<<1024}")
    cases.append("0 0 1 1 0 0 0")
    for binary in ["release","audit"]:
        args=[root/binary,"arithmetic"]
        run(args,str(len(cases))+"\n"+"\n".join(cases)+"\n")
        for bad in [f"{top-1} 0 1 1 1 0 0",f"{top} 0 1 1 0 0 0","0 1 3 1 0 0 0",
                    "1 0 0 1 0 0 0","13 1 5 3 0 1 6","13 1 5 3 0 2 7","1z 0 2 3 4 1 4"]:
            run(args,"1\n"+bad+"\n","mismatch 0 0 0\n")
    print(len(cases),"integer fixtures and 7 rejections passed in each build")


def damage():
    with (root/"records").open() as f:
        lines=[]
        ns=0
        for line in f:
            lines.append(line)
            if line.startswith("P "):
                ns+=1
                if ns==5:
                    break
    first=[j for j,s in enumerate(lines) if s.startswith("P ")]
    count=0
    for board,j in [(0,first[0]),(1,first[3])]:
        for side in [1,5]:
            start=next(pos for pos in range(j+1,len(lines)) if lines[pos].startswith(f"Q {side} "))
            query=sum(t.startswith("Q ") for t in lines[j+1:start])
            run([root/"release"],"".join(lines[:start+2]),f"mismatch {board} 0 {query+1}\n")
            for pos in [start,start+1]:
                data=lines[pos].split()
                record=pos==start
                if data[0]!=("Q" if record else "J"):
                    raise ValueError(data[0])
                for k in range(4 if record else 1,len(data)):
                    ram=k==(7 if record else 6)
                    bits=range(0,64,4) if ram else [0,63] if record and k==8 else [0]
                    if record and board==0 and k in (9,10,12,len(data)-1):
                        bits=[0,1024]
                    for bit in bits:
                        v=data.copy()
                        val=int(data[k],16 if ram else 10)^(1<<bit)
                        v[k]=format(val,"x" if ram else "d")
                        packet=lines[:start+2]
                        packet[pos]=" ".join(v)+"\n"
                        run([root/"release"],"".join(packet),f"mismatch {board} 0 {query}\n")
                        count+=1
    print(count,"damaged anchor, graph or answer fields rejected")


arithmetic()
damage()
