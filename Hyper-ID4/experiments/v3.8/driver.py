import ctypes as c
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'v3.7'))
from oracle import Oracle,ORDER,State,LIMIT,P,ZERO,published,require

U=c.c_uint64

def library(root=ROOT,inspect=False):
    with TemporaryDirectory() as tmp:
        path=Path(tmp)/'driver.so'
        flags=['-DV38'] if root==ROOT else []
        if inspect:flags.append('-DINSPECT')
        subprocess.run(['gcc','-O3','-march=native','-std=c17','-fPIC','-shared','-Wpedantic','-Wall','-Wextra','-Werror','-I',str(root),*flags,str(HERE/'driver.c'),'-ldl','-o',str(path)],check=True)
        lib=c.CDLL(str(path))
    lib.prepare.restype=U
    lib.prepare.argtypes=[c.c_char_p,c.c_uint,c.c_int]
    lib.hint.argtypes=[U,c.c_int]
    lib.batch.restype=U
    return lib

def sample(lib,values,initial=None):
    count=len(values)
    runs=(U*count)(*values)
    states=(State*count)()
    if initial is not None:
        for i,s in enumerate(initial):states[i]=State.pack(s)
    counters=(U*9)()
    start=time.monotonic_ns()
    dt=lib.batch(count,runs,states)
    outside=time.monotonic_ns()-start
    require(dt<=outside,'time containment')
    lib.metrics(counters)
    return [x.fields() for x in states],list(counters),dt,outside

def digest(rows):
    return hashlib.sha256(json.dumps(rows,separators=(',',':')).encode()).hexdigest()
