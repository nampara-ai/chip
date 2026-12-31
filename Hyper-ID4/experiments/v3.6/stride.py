import json
import os
from pathlib import Path
from subprocess import PIPE, run
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
ROM = json.loads((HERE.parent / "v3.5" / "roms.json").read_text())["hist32"]
FLAGS = ["-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror", "-march=native"]
MUTATIONS = {
    "spatial shift": ("h-stride_pitch", "h-1U"),
    "boundary carry": ("n*4625U+60911U", "n*4625U+1U"),
    "bin delta": ("event.bins,stride_neg(prev.bins)", "event.bins,prev.bins"),
    "phase": ("x*stride_inv+1U", "x*stride_inv+2U"),
    "prefix": ("end.bins,stride_neg(prefix.bins)", "end.bins,prefix.bins"),
    "suffix": ("cycles-71U", "cycles-1U"),
    "weighted edges": ("id4_stride_edge_rounds+=edges", "id4_stride_edge_rounds+=edges+1"),
    "debit": ("id4_exact_cycles+=budget-left", "id4_exact_cycles+=budget-left+1"),
    "rounds": ("id4_exact_rounds+=rounds+edges", "id4_exact_rounds+=rounds+edges+1"),
}


def build(test, artifact=None, sanitize=False):
    flags = list(FLAGS)
    if artifact:
        flags.append(f'-DSTRIDE_ARTIFACT="{artifact}"')
    if sanitize:
        flags += ["-O1", "-g", "-fsanitize=address,undefined", "-fno-sanitize-recover=all",
                  "-fno-omit-frame-pointer", "-no-pie"]
    else:
        flags += ["-O1" if artifact else "-O3"]
    run([os.environ.get("CC", "gcc"), *flags, HERE / "stride_test.c", "-ldl", "-o", test],
        check=True)


def main():
    with TemporaryDirectory(prefix="stride-") as root:
        test = Path(root) / "test"
        artifact = Path(root) / "artifact.h"
        other = Path(root) / "sanitized.h"
        build(test)
        run([test, ROM], check=True, timeout=120)
        run([test, ROM, artifact], check=True)
        original = artifact.read_text()
        build(test, artifact, sanitize=True)
        env = dict(os.environ)
        env.setdefault("ASAN_OPTIONS", "detect_leaks=0")
        run([test, ROM, other], check=True, env=env)
        if original != other.read_text():
            raise RuntimeError("Planner output differs with instrumentation")
        run([test, ROM], check=True, timeout=120, env=env)
        for name, (before, after) in MUTATIONS.items():
            if original.count(before) != 1:
                raise RuntimeError(f"Update mutation site for {name}")
            artifact.write_text(original.replace(before, after))
            build(test, artifact)
            check = run([test, ROM], stdout=PIPE, stderr=PIPE, timeout=120, text=True)
            if check.returncode not in (8, 9) or "counterexample" not in check.stderr:
                raise RuntimeError(f"Mutation did not yield a counterexample for {name} {check}")
            print(name, check.stderr.strip())


if __name__ == "__main__":
    main()
