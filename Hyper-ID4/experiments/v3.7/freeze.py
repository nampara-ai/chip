from pathlib import Path
import hashlib
import json
import subprocess
import secrets
import sys

HERE=Path(__file__).resolve().parent
BASE=HERE.parents[1]
PARENT="8cc4a73431d510ac86a4a8d9ff13f079e522d036"
FILES=sorted([p for folder in ("include","layer1","layer2","layer3","layer4","src")
              for p in (BASE/folder).glob("*.[ch]")]+
             [BASE/"Makefile",BASE/"experiments/v3.5/roms.json",HERE/"Protocol.md",HERE/"freeze.py"])
PIN=HERE/"FROZEN.json"
SEEDS=HERE/"seeds.json"

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def sources():
    return {str(p.relative_to(BASE)):sha(p) for p in FILES}

def verify(binary=False):
    rec=json.loads(PIN.read_bytes())
    if rec["base"]!=PARENT or rec["sources"]!=sources():
        raise ValueError("frozen compiler differs")
    if binary and rec["binary"]!=sha(BASE/"build/hyper_cpu"):
        raise ValueError("frozen executable differs")
    if json.loads(SEEDS.read_bytes())["manifest"]!=sha(PIN):
        raise ValueError("seed manifest differs")
    return rec

def seal():
    ids=subprocess.check_output(["git","rev-parse","HEAD","HEAD^","HEAD^{tree}"],cwd=BASE,text=True).splitlines()
    if ids[1]!=PARENT or PIN.exists() or SEEDS.exists():
        raise ValueError("require first unsealed child of frozen v3.6")
    for name,p in zip(sources(),FILES,strict=True):
        raw=subprocess.check_output(["git","show","HEAD:Hyper-ID4/"+name],cwd=BASE)
        if raw!=p.read_bytes():raise ValueError(name)
    with PIN.open("x") as f:
        print(json.dumps(dict(commit=ids[0],base=PARENT,tree=ids[2],sources=sources(),
                              binary=sha(BASE/"build/hyper_cpu")),indent=2),file=f)
    with SEEDS.open("x") as f:
        print(json.dumps(dict(manifest=sha(PIN),blind=secrets.token_hex(16),
                              challenge=secrets.token_hex(16),stress=secrets.token_hex(8)),indent=2),file=f)

if __name__=="__main__":
    if sys.argv[1:]==["--seal"]:seal()
    print("verified",verify("--binary" in sys.argv)["commit"])
