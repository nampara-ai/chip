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
        for line in f:
            lines.append(line)
            if line.startswith("P ") and sum(s.startswith("P ") for s in lines)==9:
                lines.extend(next(f) for _ in range(3))
                break
    first=[j for j,s in enumerate(lines) if s.startswith("P ")]
    count=0
    for board,j in [(0,first[0]),(1,first[8])]:
        run([root/"release"],"".join(lines[:j+4]),f"mismatch {board} 0 2\n")
        for pos,expected in [(j+1,"J"),(j+3,"Q")]:
            data=lines[pos].split()
            if data[0]!=expected:
                raise ValueError(data[0])
            pre="".join(lines[:pos])
            query=int(expected=="Q")
            for k in range(4 if query else 1,len(data)):
                ram=k==(7 if query else 4)
                value=int(data[k],16 if ram else 10)
                bits=range(0,64,4) if ram else [0,63] if query and k==8 else [0]
                if query and board==0 and k in (9,10,12):
                    bits=[0,1024]
                for bit in bits:
                    v=data.copy()
                    corrupt=value^(1<<bit)
                    v[k]=format(corrupt,"x" if ram else "d")
                    run([root/"release"],pre+" ".join(v)+"\n"+"".join(lines[pos+1:j+4]),f"mismatch {board} 0 {query}\n")
                    count+=1
    print(count,"damaged prefix or reply fields rejected")


arithmetic()
damage()
