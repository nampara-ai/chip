import argparse
import os
from hashlib import sha256
from pathlib import Path
from shutil import copytree
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parent
SDK = "df6c7ee28066978977a620a6239d5c1ab1d784b109182e82d5909cd1da929205"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("sdk", type=Path)
    p.add_argument("--first", action="store_true")
    a = p.parse_args()
    if sha256(a.sdk.read_bytes()).hexdigest() != SDK:
        raise SystemExit("Expected Hyper-ID4-SDK.zip from 56cd0d3")
    base = ROOT/"baseline"
    trial = ROOT/"Hyper-ID4"
    if any(path.exists() or path.is_symlink() for path in (base,trial)):
        raise SystemExit("Use a fresh extraction. An output directory is present.")
    patch = ROOT/("diagnostic/first.patch" if a.first else "v3.3.patch")
    manifest = ROOT/"diagnostic"/("first-sha256.txt" if a.first else "final-sha256.txt")
    with TemporaryDirectory(dir=ROOT) as tmp:
        scratch = Path(tmp)
        with ZipFile(a.sdk) as sdk:
            sdk.extractall(scratch/"baseline")
        working = scratch/"Hyper-ID4"
        copytree(scratch/"baseline/Hyper-ID4",working)
        env = dict(os.environ, GIT_CEILING_DIRECTORIES=str(scratch.resolve()))
        apply = ["git","apply","--no-index","--whitespace=error"]
        subprocess.run([*apply, "--check", patch],cwd=working,check=True,env=env)
        subprocess.run([*apply, patch],cwd=working,check=True,env=env)
        for line in manifest.read_text().splitlines():
            expected, path = line.split()
            member = path.split("Hyper-ID4/",1)[1]
            if member.startswith("layer4/") and sha256((working/member).read_bytes()).hexdigest() != expected:
                raise SystemExit(f"Source mismatch in {member}")
        subprocess.run(["make","sdk-refresh"],cwd=working,check=True)
        for tree in (scratch/"baseline/Hyper-ID4",working):
            subprocess.run(["make","sdk-check","build/hyper_cpu"],cwd=tree,check=True)
        (scratch/"baseline").rename(base)
        working.rename(trial)
    print("Built",patch.name,"and v3.2 in separate directories")


if __name__ == "__main__":
    main()
