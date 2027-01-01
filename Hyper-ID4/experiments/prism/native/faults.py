import os
from pathlib import Path
import subprocess
import sys

root=Path(sys.argv[1])
with (root/"probe-rows").open() as f:
    boards=int(f.readline())
    head=f.readline()
    wires,inputs,*rest=map(int,head.split())
    header="1\n"+head+"".join(f.readline() for _ in range(64+wires+inputs))
    row=[int(x) for x in f.readline().split()]
    if len(row)!=8+wires or boards<=0:
        raise ValueError("probe layout")


def test(binary,values,index):
    packet=header+" ".join(map(str,values))+"\n"
    result=subprocess.run([root/binary],input=packet.encode(),capture_output=True,
                          env=dict(os.environ,ASAN_OPTIONS="detect_leaks=0"))
    if result.returncode!=1 or result.stderr!=f"mismatch 0 0 {index}\n".encode():
        raise ValueError(binary,values,index,result.returncode,result.stderr[:400])


for binary in ["release-probe","audit-probe"]:
    test(binary,row,1)
    count=0
    for i in range(len(row)):
        for bit in range({0:8,1:16,2:4,3:64,4:64}.get(i,1)):
            changed=row.copy()
            changed[i]^=1<<bit
            test(binary,changed,0)
            count+=1
    print(binary,count,"damaged sweep fields rejected")
