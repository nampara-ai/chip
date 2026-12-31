from concurrent.futures import ThreadPoolExecutor
import ctypes as c
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from freeze import verify
from predictions import BASE, HERE, EXACT, ROMS, BYTES, require, state, cpu_from
from prepare import library, get, direct, digest

EXE=BASE/"reference/ID4-3G/build/cpu_mna"


def compare(item):
    k,work,dest,rerun=item
    fs=[]
    for v in ("3.6","E36"):
        for name in ("native.so","audit.so"):
            fs.append(library(work/f"{k}-{v}"/name))
    values=[get(c.CDLL(str(work/f"{k}-E36"/file)),"exact_cycles") for file in ("native.so","audit.so")]
    first=0
    if k in EXACT:
        for t in range(1,257):
            direct(fs[2],t)
            if values[0].value:
                first=t
                break
        require(first>0,k)
    n=first+11 if first else 36
    path=dest/(k+".jsonl")
    if rerun:
        with TemporaryDirectory() as d:
            image=Path(d)/"bytes.rom"
            image.write_bytes(BYTES[k])
            r=subprocess.run([EXE,"--rom",image,"--cycles",str(n),"--matched","--summary-only"],
                             check=True,capture_output=True)
            path.write_bytes(r.stderr)
    records=list(map(json.loads,path.read_text().splitlines()))
    end=records.pop()
    require(len(records)==n==end["cycles"] and end["ok"]==end["matched"]==1 and
            end["nodes"]==1016 and end["transistors"]==2626 and end["peak_kcl_A"]<=5e-13,k)
    cpu=cpu_from((0,0,0,0))
    accelerated=0
    for i,r in enumerate(records,1):
        op=BYTES[k][cpu.pc]
        require((i,cpu.pc,op)==(r["cycle"],r["address"],r["instruction"]),k)
        expected=cpu.step(op)
        require(state(r)==expected and all(direct(f,i)==expected for f in fs),(k,i))
        require(values[0].value==values[1].value<=i,(k,i,"debit"))
        accelerated+=bool(values[0].value)
    require(bool(accelerated)==(k in EXACT),k)
    return dict(name=k,cycles=n,first_debit=first,accelerated=accelerated,min_margin=min(r["margin_V"] for r in records),
                peak_kcl=end["peak_kcl_A"],sha256=digest(path))


if __name__=="__main__":
    verify()
    os.environ["OMP_NUM_THREADS"]="1"
    work,dest=map(Path,sys.argv[1:3])
    dest.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=int(sys.argv[3])) as pool:
        for r in pool.map(compare,[(k,work.resolve(),dest,"--simulate" in sys.argv) for k in ROMS]):
            print(json.dumps(r),flush=True)
