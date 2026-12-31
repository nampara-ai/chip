from pathlib import Path
import sys
import subprocess

base = Path(sys.argv[1])
with (base/"records").open("rb") as f:
    f.readline()
    lines = [f.readline() for _ in range(512)]
header = lines[0].split()
watches, wires = map(int,header[:2])
header[3] = b"1"
lines[0] = b" ".join(header)+b"\n"
idx = 1+watches+wires
queries = int(lines[idx].split()[3])
q = idx+1
row = q+queries+1
carry = next(i for i in range(row,row+16) if lines[i].split()[6]==b"1")


def probe(i, k, mask=1):
    if k is None:
        body = b"".join(lines[:i])
    else:
        fields = lines[i].split()
        radix = 16 if (i==q and k==10) or (i>=row and k==9) or (i==row-1 and k==3) else 10
        value = int(fields[k],radix)^mask
        fields[k] = format(value,"x" if radix==16 else "d").encode()
        body = b"".join(lines[:i])+b" ".join(fields)+b"\n"+b"".join(lines[i+1:])
    result = subprocess.run([base/"release"],input=b"1\n"+body,capture_output=True)
    depth = max(0,i-row)
    expected = {f"mismatch at window {0 if i==q else queries} row {depth} visit {depth*16+j}\n"
                for j in range(16 if i>=row and k is not None else 1)}
    if result.returncode!=1 or result.stderr.decode() not in expected:
        raise ValueError((i,k,result.stderr,expected))


probe(row+16,None)
checks = 0
for i, fields in [(q,range(5,14+wires)),(row-1,range(4)),(row,range(10+wires))]:
    for k in fields:
        probe(i,k,1<<63 if i==q and k==6 else 1)
        checks+=1
probe(carry,8,32)
print("C rejected",checks+1,"individual field changes at their first affected window or row")
