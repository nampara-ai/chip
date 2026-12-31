from pathlib import Path
import sys
import subprocess

base=Path(sys.argv[1])
with (base/"records").open("rb") as f:
    first=f.readline()
    lines=[f.readline() for _ in range(96)]
watch,wires=map(int,lines[0].split()[:2])
idx=1+watch+wires
queries=int(lines[idx].split()[3])
q=idx+1
row=q+queries+1
total=0
for i,columns in [(q,range(5,11+wires)),(row,[0,1,2,3,5,6,7,*range(8,8+wires)])]:
    for k in columns:
        values=lines[i].split()
        radix=16 if i==q and k==10 else 10
        v=int(values[k],radix)^1
        values[k]=format(v,"x" if radix==16 else "d").encode()
        edited=b" ".join(values)+b"\n"
        data=first+b"".join(lines[:i])+edited+b"".join(lines[i+1:])
        result=subprocess.run([base/"release"],input=data,capture_output=True)
        expected=f"mismatch at window {0 if i==q else queries} row 0 visit 0\n"
        if result.returncode!=1 or result.stderr.decode()!=expected:
            raise ValueError((i,k,result.stderr))
        total+=1
print("C rejects",total,"damaged fields at the affected window or row")
