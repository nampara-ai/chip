import argparse
import ctypes as c
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

from freeze import verify
from predictions import HERE, BASE, ROMS, OLD, EXACT, BUDGET, require, state
from prepare import digest, get, library, direct, audit

LABELS = ("3.5","3.6")
VERSIONS = ("3.5","3.6","E35","E36")


def capture(name,label,tree,out):
    out.mkdir()
    gcc = shutil.which("gcc")
    wrapper = out/"gcc"
    wrapper.write_text("""#!/bin/sh
set -eu
"$REAL_GCC" "$@"
for file do
    case "$file" in
        */rom.c) cp "$file" "$OUT/source.c" ;;
        */rom.so) cp "$file" "$OUT/native.so" ;;
    esac
done
""")
    wrapper.chmod(0o700)
    exact = label.startswith("E")
    env = dict(os.environ, OUT=str(out), REAL_GCC=gcc, PATH=str(out)+os.pathsep+os.environ["PATH"])
    exe = tree/"build/hyper_cpu"
    args = [exe,"--hex",ROMS[name],"--cycles",str(BUDGET[name])]
    args.extend(["--exact"] if exact else ["--jit-only","--no-skip"])
    cli = json.loads(subprocess.check_output(args,env=env,timeout=120))
    subprocess.run([gcc,"-O3","-march=native","-DID4_AUDIT","-shared","-fPIC","source.c","-o","audit.so"],
                   cwd=out,check=True)
    subprocess.run(["objcopy","--dump-section",".text=code","native.so","copy"],cwd=out,check=True)
    source = (out/"source.c").read_text()
    size = subprocess.check_output(["size",out/"native.so"],text=True).splitlines()[1].split()
    result = audit(out/"audit.so",BUDGET[name],exact)
    plans = dict(re.findall(r'id4_plan_(\d+)\[\]="([a-z]+)"',source))
    require(state(cli)==result["state"],(name,label,"audit state"))
    require(result["counts"].get("exact_cycles",0)==cli["skipped_cycles"],"audit debit")
    require(("id4_exact_cycles" in source)==exact,"path")
    if label=="E36":
        lib = c.CDLL(str(out/"audit.so"))
        for key in ("edge_cycles","edge_rounds"):
            result["counts"][key] = get(lib,"stride_"+key).value
            require(cli["l4_"+key]==result["counts"][key],key)
    files = sorted(p for dirname in ("include","layer1","layer2","layer3","layer4","src")
                   for p in (tree/dirname).glob("*.[ch]"))+[exe]
    return dict(name=name,label=label,hex=ROMS[name],inputs={str(x.relative_to(tree)):digest(x) for x in files},
                sha256={k:digest(out/k) for k in ("code","source.c","native.so","audit.so")},
                cli=cli,audit=result,plans=plans,text=int(size[0]),data=int(size[1]),bss=int(size[2]),
                packed="finish[][16]" in source)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("frozen",type=Path)
    p.add_argument("work",type=Path)
    p.add_argument("results",type=Path)
    p.add_argument("--shard",type=int,nargs=2,default=(0,1))
    a=p.parse_args()
    os.environ["OMP_NUM_THREADS"]="1"
    verify()
    slot,shards=a.shard
    require(0<=slot<shards<=len(ROMS),"sharding")
    work=a.work.resolve()
    work.mkdir(exist_ok=True)
    a.results.mkdir(exist_ok=True)
    dest=a.results/("modules.jsonl" if shards==1 else f"modules.{slot}")
    with dest.open("x") as f:
        for i,name in enumerate(ROMS):
            if i%shards != slot:
                continue
            for label in VERSIONS:
                tree=a.frozen.resolve() if label in ("3.5","E35") else BASE
                row = capture(name,label,tree,work/(name+"-"+label))
                print(json.dumps(row),file=f,flush=True)
                print(name,label,row["plans"],row["audit"]["counts"],flush=True)
