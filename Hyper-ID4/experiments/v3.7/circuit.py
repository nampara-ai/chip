from pathlib import Path
import sys
import json
import subprocess
import ctypes as c
from tempfile import TemporaryDirectory
from freeze import verify, HERE, BASE, sha
sys.path.insert(0,str(HERE.parent/"v3.6"))
from predictions import ROMS, BYTES, require, state, cpu_from, COLD
from prepare import library, get, direct

def main(modules,out,simulate):
    verify()
    fixture=HERE.parent/"v3.6/results/circuit"
    for k in ROMS:
        old=fixture/(k+".jsonl")
        path=out/(k+".jsonl") if k in COLD else old
        if simulate and k in COLD:
            with TemporaryDirectory() as d:
                rom=Path(d)/"rom"
                rom.write_bytes(BYTES[k])
                args=[BASE/"reference/ID4-3G/build/cpu_mna","--rom",rom,"--cycles","120","--matched","--summary-only"]
                proc=subprocess.run(args,capture_output=True,check=True)
                with path.open("xb") as f:f.write(proc.stderr)
        rows=[json.loads(line) for line in path.read_text().splitlines()]
        end=rows.pop()
        require(len(rows)==end["cycles"] and end["ok"]==end["matched"]==1 and end["nodes"]==1016 and
                end["transistors"]==2626 and end["peak_kcl_A"]<=5e-13,k)
        archived=list(map(json.loads,old.read_text().splitlines()))[:-1]
        require(len(rows)>=len(archived) and all(state(i)==state(j) for i,j in zip(rows,archived)),k)
        cpu=cpu_from((0,0,0,0))
        impl=[library(modules/(k+"-"+v)/p) for v in ("3.7","E37") for p in ("native.so","audit.so")]
        vals=[get(c.CDLL(str(modules/(k+"-E37")/p)),"exact_cycles") for p in ("native.so","audit.so")]
        total=0
        for i,r in enumerate(rows,1):
            op=BYTES[k][cpu.pc]
            require((i,cpu.pc,op)==(r["cycle"],r["address"],r["instruction"]),k)
            want=cpu.step(op)
            require(state(r)==want and all(direct(f,i)==want for f in impl),(k,i))
            require(vals[0].value==vals[1].value<=i,(k,i,"debit"))
            total+=int(vals[0].value>0)
        require((total==0)==(k in COLD),k)
        print(json.dumps(dict(name=k,cycles=len(rows),source="new" if k in COLD else "archived",
                              charged=total,sha256=sha(path),peak_kcl=end["peak_kcl_A"])),flush=True)

if __name__=="__main__":
    main(Path(sys.argv[1]),Path(sys.argv[2]),"--simulate" in sys.argv)
