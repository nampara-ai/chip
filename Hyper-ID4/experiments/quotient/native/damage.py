from pathlib import Path
import subprocess
import sys

base = Path(sys.argv[1])
with (base/"records").open("rb") as f:
    lines = [f.readline() for _ in range(512)]
    rest = f.read()
watches,wires = map(int,lines[1].split()[:2])
profile = 2+watches+wires
queries = int(lines[profile].split()[3])
q = profile+1
head = q+queries
top = head
positions = visits = 0
for _ in range(15):
    product,classes,nodes = map(int,lines[top].split()[2:5])
    positions += 16*product
    visits += 16*product+15*classes
    top += 1+classes+nodes
decision = top-int(lines[top].split()[21])
leaf = top+int(lines[top].split()[4])+int(lines[decision].split()[1])
if int(lines[leaf].split()[-2])!=1:
    raise ValueError("missing transformation")


def probe(line,column,radix=10,flip=1):
    row = lines[line].split()
    row[column] = format(int(row[column],radix)^flip,"x" if radix==16 else "d").encode()
    body = b"".join(lines[:line])+b" ".join(row)+b"\n"+b"".join(lines[line+1:])+rest
    result = subprocess.run([base/"release"],input=body,capture_output=True)
    wm = 0 if line==q else queries
    pos,start = (positions,visits) if line>=top else (0,0)
    allowed = {f"mismatch at window {wm} row {pos} visit {start+j}\n" for j in range(16)}
    if result.returncode!=1 or result.stderr.decode() not in allowed:
        raise ValueError((line,column,result.stderr,wm,pos,start))


checks = 0
for i,fields in [(q,range(5,14+wires)),(head,[0,1,2,*range(5,21),21]),(head+1,range(9+wires)),
                 (top,[0,1,2,*range(5,21),21]),(decision,[1]),(leaf,[-1])]:
    for k in fields:
        probe(i,k,16 if i==q and k==10 or i==leaf else 10,1<<63 if i==q and k==6 else 1)
        checks+=1
print("C rejected",checks,"corrupted fields at the affected position")
