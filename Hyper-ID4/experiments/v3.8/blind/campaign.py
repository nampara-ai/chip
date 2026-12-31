import argparse
from collections import Counter
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile

from draw import place, plan, recipe
from witness import ROOT, connect, witnesses

DIR = Path(__file__).resolve().parent
PIN = DIR.parent / "FROZEN.sha256"
MODES = ("release", "audit")


def validate():
    if not __debug__:
        raise RuntimeError("Python assertions required")
    subprocess.run(["sha256sum", "--quiet", "-c", PIN], cwd=ROOT, check=True)
    keys = {line.split(maxsplit=1)[1].lstrip(" *").removeprefix("./")
            for line in PIN.read_text().splitlines() if line.strip() and not line.startswith("#")}
    required = ["layer4/jit_compiler.c", "layer4/jit_compiler.h", "include/id4_state.h"]
    required += [str((DIR / n).relative_to(ROOT)) for n in
                 ("draw.py", "witness.py", "walk.c", "observe.c", "campaign.py", "Protocol.md")]
    if set(required) - keys:
        raise ValueError(f"manifest omissions {sorted(set(required) - keys)}")
    return sha256(PIN.read_bytes()).hexdigest()


def previous():
    src = ROOT / "experiments"
    prior = list(json.loads((src / "v3.5/roms.json").read_bytes()).values())
    for version, sets in (("v3.6", ["blind", "challenge", "stride_roms"]),
                          ("v3.7", ["unseen", "variants", "domain"])):
        for name in sets:
            rows = json.loads((src / version / f"{name}.json").read_bytes())
            prior.extend(row["hex"] for row in rows)
    return {bytes.fromhex(h).ljust(256, b"\0") for h in prior}


def store(path, data):
    with path.open("x") as f:
        print(json.dumps(data, indent=2, sort_keys=True), file=f)


def compile_tools(tmp):
    gcc = shutil.which("gcc")
    flags = [gcc, "-std=c17", "-O3", "-march=native", "-Wall", "-Wextra", "-Wpedantic", "-Werror", "-I."]
    subprocess.run([*flags, DIR/"walk.c", "-shared", "-fPIC", "-o", tmp/"walk.so"], cwd=ROOT, check=True)
    subprocess.run([*flags, DIR/"observe.c", "layer4/jit_compiler.c", "-ldl", "-o", tmp/"observer"],
                   cwd=ROOT, check=True)
    calibrated = int(subprocess.check_output([tmp/"observer"], cwd=ROOT, text=True))
    if calibrated != 1 << 20:
        raise ValueError("calibration count")
    wrapper = tmp / "gcc"
    wrapper.write_text(f'#!/bin/sh\nexec {shlex.quote(gcc)} "$@" -DID4_AUDIT\n')
    wrapper.chmod(0o700)
    return calibrated


def generate(seed, trace):
    prior = previous()
    seen = set(prior)
    cases = []
    for i, (group, family, widths, layout) in enumerate(plan()):
        case = dict(name=f"fresh{i:02d}", group=group, family=family, widths=widths, layout=layout)
        try:
            case |= place(recipe(seed, group, family, widths), layout)
            raw = bytes.fromhex(case["hex"]).ljust(256, b"\0")
            if raw in seen:
                raise ValueError("duplicate of prior image" if raw in prior else "duplicate in new set")
            seen.add(raw)
            case = witnesses(case, trace)
        except Exception as e:
            case["failure"] = f"generator or witness {type(e).__name__} {e}"
        cases.append(case)
    assert len(cases) == 48
    return cases


def evaluate(case, tmp, mode):
    out = {k: case[k] for k in ("name", "group", "family", "layout")}
    if "failure" in case:
        return out | {"failure": case["failure"]}
    env = dict(os.environ, OMP_NUM_THREADS="1")
    if mode == "audit":
        env["PATH"] = str(tmp) + os.pathsep + env["PATH"]
    args = [tmp/"observer", case["name"], case["hex"], str(case["head"]), str(int(mode == "audit"))]
    stops = [*case["basic"], [len(case["distant"])], *case["distant"], case["basic"][0]]
    data = "\n".join(" ".join(map(str, x)) for x in stops) + "\n"
    try:
        result = subprocess.run(args, env=env, input=data, text=True, capture_output=True,
                                cwd=ROOT, timeout=120)
        if result.returncode or result.stderr:
            return out | dict(failure=[result.returncode, result.stderr[-2048:], result.stdout[-512:]])
        obs = json.loads(result.stdout)
        for tag in ("first", "long", "repeat"):
            v = obs[tag]
            if v["kind"] and {1:"stream", 2:"subspace", 3:"component"}[v["kind"]] not in obs["plans"].values():
                raise ValueError(f"inconsistent plan {obs}")
        if obs["large_requests"] != len(case["distant"]):
            raise ValueError("witness count")
        return out | obs
    except Exception as exc:
        return out | dict(failure=f"observer {type(exc).__name__} {exc}"[:1500])


def summary(rows):
    good = [row for row in rows if "failure" not in row]
    def coverage(rr):
        return dict(attempted=len(rr), passed=sum("failure" not in row for row in rr),
                    at_million=sum(row.get("first", {}).get("debit", 0) > 0 for row in rr),
                    at_billion=sum(row.get("long", {}).get("debit", 0) > 0 for row in rr),
                    used=Counter({1:"stream", 2:"subspace", 3:"component"}[row["long"]["kind"]]
                                 for row in rr if "failure" not in row and row["long"]["kind"]
                                 and row["long"]["debit"] > row["long"]["edge"]))
    return dict(all=coverage(rows), matched=coverage(rows[:32]), broad=coverage(rows[32:]),
                by_family={family:coverage([r for r in rows if r["family"] == family])
                           for family in sorted({r["family"] for r in rows})},
                matched_layouts={layout:coverage([r for r in rows[:32] if r["layout"] == layout])
                                 for layout in sorted({r["layout"] for r in rows})},
                endpoints=[sum(row["endpoints"][m] for row in good) for m in [0, 1]],
                splits=[sum(row["splits"][m] for row in good) for m in [0, 1]],
                steps=sum(row["reference_steps"] for row in good),
                large_offered=sum(row["large_requests"] for row in good),
                large_completed=sum(row["large_completed"] for row in good))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("seed")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if not re.fullmatch("[0-9a-f]{64}", args.seed):
        raise ValueError("256-bit seed as 64 lowercase hex digits")
    pin = validate()
    output = args.output.resolve()
    output.mkdir()
    store(output / "draw.json", dict(seed=args.seed, manifest=pin, prior=len(previous())))
    reports = {}
    with tempfile.TemporaryDirectory() as name:
        tmp = Path(name)
        calibration = compile_tools(tmp)
        rows = generate(args.seed, connect(tmp / "walk.so"))
        store(output / "cases.json", rows)
        print("generated", len(rows), "failures", sum("failure" in r for r in rows), flush=True)
        for mode in MODES:
            reports[mode] = []
            with (output / f"{mode}.jsonl").open("x") as f:
                for row in rows:
                    observed = evaluate(row, tmp, mode)
                    print(json.dumps(observed, sort_keys=True), file=f, flush=True)
                    reports[mode].append(observed)
                    print(mode, row["name"], observed.get("failure", observed.get("long")), flush=True)
    mismatches = [a["name"] for a, b in zip(*reports.values(), strict=True) if a != b]
    report = {k:summary(v) for k, v in reports.items()}
    report.update(calibration=calibration, configuration_differences=mismatches)
    store(output / "summary.json", report)
    assert pin == validate()
    for mode in MODES:
        print(mode, report[mode]["all"])
    if mismatches or any(report[m]["all"]["passed"] != len(rows) for m in MODES):
        raise RuntimeError("report contains failures or configuration differences")


if __name__ == "__main__":
    main()
