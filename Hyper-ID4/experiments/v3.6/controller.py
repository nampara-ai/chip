import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
SANITIZE = ["-O1", "-g", "-fsanitize=address,undefined", "-fno-omit-frame-pointer",
            "-fno-sanitize-recover=all"]
MUTATIONS = {
    "projection": ("(st->ram>>0)&15U", "(st->ram>>0)&14U", "state"),
    "cost": ("g->cost[j][x]+g->cost[j][y]", "2*g->cost[j][x]", "state"),
    "cycle": ("g->weight[z]=sum;", "g->weight[z]=sum+1;", "state"),
    "edge": ("x=g->next[j][x]; rounds", "x=g->next[j][x]^1U; rounds", "state"),
    "tail": ("return left+R;", "return left+R-1;", "state"),
    "debit": ("id4_exact_cycles+=cycles-R-left;", "id4_exact_cycles+=cycles-R-left+1;", "debit"),
    "rounds": ("id4_exact_rounds+=rounds;", "id4_exact_rounds+=rounds+1;", "rounds"),
    "guard": (" && r1 == 1 &&", " && r1 >= 0 &&", "state"),
    "plain": ("(++id4_plain)", "(id4_plain+=2)", "plain"),
}


def compiler():
    args = sys.argv[2:]
    mutant = os.environ["CONTROLLER_MUTANT"]
    if mutant:
        source, = (Path(a) for a in args if a.endswith(".c"))
        text = source.read_text()
        old, new, _ = MUTATIONS[mutant]
        if text.count(old) != 1:
            raise RuntimeError(f"{mutant} mutation did not match exactly once")
        source.write_text(text.replace(old, new))
    options = ["-DID4_AUDIT"]
    if os.environ["CONTROLLER_SANITIZE"]:
        options += SANITIZE
    real = os.environ["CONTROLLER_GCC"]
    os.execv(real, [real, *args, *options])


def run(folder):
    roms = json.loads((HERE.parent / "v3.5/roms.json").read_text())
    images = [roms[name] for name in ("shift8", "slew", "fork16")]
    gcc = shutil.which("gcc")
    host = [gcc, "-I.", "-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
            "-O3", "-march=native", str(HERE / "controller.c"), "-ldl"]
    binary = folder / "check"
    wrapper = folder / "gcc"
    wrapper.write_text(f'#!/bin/sh\nexec "{sys.executable}" -B "{Path(__file__).resolve()}" cc "$@"\n')
    wrapper.chmod(0o700)
    env = dict(os.environ, CONTROLLER_GCC=gcc, CONTROLLER_MUTANT="", CONTROLLER_SANITIZE="",
               REQUIRE_AUDIT="1", PATH=str(folder)+os.pathsep+os.environ["PATH"])
    cmd = [binary, *images]
    subprocess.run([*host, "-o", binary], check=True, cwd=BASE)
    normal = os.environ.copy()
    normal.pop("REQUIRE_AUDIT", None)
    print("Release", flush=True)
    subprocess.run(cmd, check=True, env=normal, timeout=180)
    print("Audit", flush=True)
    subprocess.run(cmd, check=True, env=env, timeout=180)
    for mutant, (_, _, reason) in MUTATIONS.items():
        probe = subprocess.run(cmd, env=env | {"CONTROLLER_MUTANT": mutant},
                               capture_output=True, text=True, timeout=180)
        if probe.returncode != 1 or f" controller {reason}\n" not in probe.stderr:
            raise RuntimeError(f"{mutant} returned {probe.returncode} with {probe.stderr}")
        print(f"Detected {mutant} through {reason}", flush=True)
    print("ASan/UBSan host and emitted C", flush=True)
    subprocess.run([*host, *SANITIZE, "-no-pie", "-o", binary], check=True, cwd=BASE)
    env.setdefault("ASAN_OPTIONS", "detect_leaks=0")
    subprocess.run(cmd, check=True, env=env | {"CONTROLLER_SANITIZE": "1"}, timeout=300)


if __name__ == "__main__":
    if sys.argv[1:2] == ["cc"]:
        compiler()
    else:
        with tempfile.TemporaryDirectory() as root:
            run(Path(root))
