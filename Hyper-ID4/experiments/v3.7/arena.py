import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from freeze import BASE, HERE, sha, verify

MODES = ("release","audit","sanitize")


def build(tmp,mode):
    san = ["-O1","-g","-fno-omit-frame-pointer","-fsanitize=address,undefined","-fno-sanitize-recover=all"]
    wrapper = tmp/"gcc"
    gcc=shutil.which("gcc")
    if mode!="release":
        extra=" ".join(san) if mode=="sanitize" else ""
        wrapper.write_text(f'#!/bin/sh\nexec {gcc} "$@" -DID4_AUDIT {extra}\n')
        wrapper.chmod(0o700)
    env=dict(os.environ,OMP_NUM_THREADS="1",PATH=str(tmp)+os.pathsep+os.environ["PATH"],
             ASAN_OPTIONS="detect_leaks=0:halt_on_error=1")
    flags=san+["-fno-pie","-no-pie"] if mode=="sanitize" else ["-O3","-march=native"]
    subprocess.run([gcc,"-std=c17","-Wall","-Wextra","-Wpedantic","-Werror","-I.",*flags,
                    str(HERE.parent/"v3.6/arena.c"),"layer4/jit_compiler.c","-ldl","-o",str(tmp/"arena")],check=True,cwd=BASE)
    subprocess.run([tmp/"arena"],env=env,check=True)
    return env


def cases(suites):
    known=json.loads((HERE.parent/"v3.5/roms.json").read_text())
    seen={bytes.fromhex(v).ljust(256,b"\0") for v in known.values()}
    names=set(known)
    previous=HERE.parent/"v3.6"
    for old in ["blind","challenge","stride_roms"]:
        for r in json.loads((previous/(old+".json")).read_bytes()):
            seen.add(bytes.fromhex(r["hex"]).ljust(256,b"\0"))
    if len(seen)!=124: raise ValueError("prior fixture count")
    names=set()
    for suite in suites:
        if suite=="known":
            rows=[dict(name=k,family="known",hex=v) for k,v in known.items()]
        elif suite in ("blind","challenge","stride_roms"):
            rows=json.loads((previous/(suite+".json")).read_bytes())
        else:
            rows=json.loads((HERE/(suite+".json")).read_text())
        for i,r in enumerate(rows):
            data=bytes.fromhex(r["hex"]).ljust(256,b"\0")
            if len(data)!=256 or (suite in ("unseen","variants","domain") and data in seen) or r["name"] in names:
                raise ValueError(("duplicate or invalid",suite,i,r))
            if not re.fullmatch("[a-zA-Z0-9_.-]+",r["name"]):
                raise ValueError("invalid name")
            seen.add(data)
            names.add(r["name"])
            yield suite,i,r


def main():
    p=argparse.ArgumentParser()
    p.add_argument("output",type=Path)
    p.add_argument("mode",choices=MODES)
    p.add_argument("suites",nargs="+",choices=["blind","challenge","stride_roms","known","unseen","variants","domain"])
    p.add_argument("--workers",type=int,default=1)
    a=p.parse_args()
    frozen=verify()["commit"]
    rows=list(cases(a.suites))
    with TemporaryDirectory() as d:
        tmp=Path(d)
        env=build(tmp,a.mode)
        def run(item):
            suite,i,r=item
            cmd=[tmp/"arena",r["name"],r["hex"],str(int(a.mode!="release"))]
            record=dict(cpu=frozen,suite=suite,mode=a.mode,index=i,family=r["family"],name=r["name"],hex=r["hex"])
            try:
                t=subprocess.run(cmd,env=env,capture_output=True,text=True,timeout=180)
                if t.returncode or t.stderr:
                    return record | dict(failure=[t.returncode,t.stderr[-2048:],t.stdout[-512:]])
                return record | json.loads(t.stdout)
            except (subprocess.TimeoutExpired,ValueError) as exc:
                return record | dict(failure=str(exc))
        failures=0
        with a.output.open("x") as f, ThreadPoolExecutor(max_workers=a.workers) as pool:
            for x in pool.map(run,rows):
                print(json.dumps(x),file=f,flush=True)
                print(x["name"],x.get("debit"),x.get("plans"),x.get("failure",""),flush=True)
                failures+="failure" in x
        if failures:
            raise RuntimeError(f"{failures} of {len(rows)} runs failed")


if __name__=="__main__":
    main()
