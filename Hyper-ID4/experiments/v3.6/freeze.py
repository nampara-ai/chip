import hashlib
import json
from pathlib import Path
import subprocess
import sys
import secrets

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
PIN = HERE/"FROZEN.json"
FILES = sorted([p for k in ("include","layer1","layer2","layer3","layer4","src")
                for p in (BASE/k).glob("*.[ch]")] +
               [BASE/"Makefile",BASE/"sdk/runtime.py",BASE/"experiments/v3.5/roms.json",
                *[HERE/(name+".md") for name in ("Protocol","Cascade","Controller","Stride","Inverse")]])


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def verify(binary=False):
    record = json.loads(PIN.read_bytes())
    if {str(p.relative_to(BASE)):sha(p) for p in FILES} != record["sources"]:
        raise ValueError("freeze input mismatch")
    if binary and sha(BASE/"build/hyper_cpu") != record["binary"]:
        raise ValueError("binary mismatch")
    return record


if __name__=="__main__":
    if sys.argv[1:]==["--seal"]:
        pin = subprocess.check_output(["git","rev-parse","HEAD"],cwd=BASE,text=True).strip()
        if pin != "12c99b8f0175e0f952f0aa47f86c7fda44f9a1da":
            raise ValueError("freeze HEAD mismatch")
        subprocess.run(["git","diff","--exit-code","HEAD","--",*FILES],check=True,cwd=BASE)
        with PIN.open("x") as dest:
            print(json.dumps(dict(commit=pin,base="cd58ffbe3cddf1823806f69948eed3bc0cc471c9",
                        sources={str(p.relative_to(BASE)):sha(p) for p in FILES},
                        binary=sha(BASE/"build/hyper_cpu")),indent=2),file=dest)
        verify(True)
        with (HERE/"seeds.json").open("x") as dest:
            print(json.dumps(dict(manifest=sha(PIN),**{k:secrets.token_hex(16)
                            for k in ("blind","challenge","stride")}),indent=2),file=dest)
    print("verified",verify("--binary" in sys.argv)["commit"])
