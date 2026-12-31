import hashlib
from pathlib import Path
import struct
import subprocess
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[2]/"reference/ID4-3G/verify"))
from id4 import CPU


def table(op):
    x = op&15
    pc = (op*73+23)%256
    jump = (pc+(x+8)%16-8)%256
    cpu = CPU()
    data = bytearray()
    for f in range(16):
        for v in range(256):
            cpu.pc, cpu.flags = pc, f
            cpu.r = [5,10,3,12]
            cpu.r[x//4] = v%16
            cpu.r[x%4] = v//16
            cpu.ram = [(j*7+v+f+op)%16 for j in range(16)]
            p, r, flags, _ = cpu.step(op)
            z = cpu.ram[x]
            checks = [True,p==(pc+1)%256,p==jump,r%16==x,r%16==15-x,
                      r%4==1 and z%4==2,r%2==1 and bool(z&2),
                      flags&5==x&5,p==(pc+25)%256,z%4==3]
            hits = sum(2**i for i,ok in enumerate(checks) if ok)
            data += struct.pack("<BHB16BH",p,r,flags,*cpu.ram,hits)
    return hashlib.sha256(data).hexdigest()


if __name__=="__main__":
    measured = subprocess.check_output(["node",HERE/"isa.js"],text=True,timeout=90).splitlines()
    if len(measured)!=256:
        raise ValueError("incomplete table")
    for op,row in enumerate(measured):
        if row!=table(op):
            raise ValueError("instruction mismatch",op)
    print("opcodes=256 comparisons=1048576 stale_inputs=pass signature="+hashlib.sha256("".join(measured).encode()).hexdigest())
