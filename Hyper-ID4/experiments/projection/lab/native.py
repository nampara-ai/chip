import hashlib
import json
import os
import subprocess
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from draw import HERE, draw, encode, require, reference
from id4 import pack


emit = """
"use strict";
const {emitC}=require("../web/projection.js");
const jobs=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const code=jobs.map(({devices,wires,states})=>{
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  return emitC(devices,wires,states,true);
});
console.log(JSON.stringify(code));
"""


def constant(x):
    return f"UINT64_C({int(x)})"


def group(items):
    return "{" + ",".join(str(x) for x in items) + "}"


def state(s):
    return group([constant(pack(s["ram"])), s["regs"], s["pc"], s["flags"]])


def watch(w):
    def side(which):
        ram = [0] * 16
        seen = set()
        for i, m, v in w.get("ram", []):
            require(i not in seen)
            seen.add(i)
            ram[i] = (m, v)[which]
        return state(dict(ram=ram, **{key: w.get(key, (0, 0))[which] for key in ("pc", "flags", "regs")}))
    return group([side(0), side(1), *w.get("op", (0, 0))])


def link(w):
    return group([w["source"], w["target"], constant(w["trigger"]), "SOURCE_" + w["field"].upper(),
                  w["index"], w["digit"], w["scale"], w["bias"], "WRITE_" + w["mode"].upper()])


def declaration(i, job):
    units, wires, calls = job["devices"], job["wires"], job["limits"]
    require(len(units) <= 8 and len(wires) <= 64 and len(calls) <= 32)
    return group(["prefix" + str(i), len(units), len(wires), len(calls), group(group(d["rom"]) for d in units),
                  group(map(state, job["states"])), group(group(map(watch, d["watches"])) for d in units),
                  group(len(d["watches"]) for d in units), group(constant(d["publish"]) for d in units),
                  group(map(link, wires)), group(map(constant, calls))])


def prepare(seed):
    jobs, expected, groups = [], [], []
    for kind, spec, wants in draw(seed)[0]:
        if kind not in ("history", "joins", "public", "backedge"):
            continue
        units, wires, initial = spec["devices"], spec["wires"], spec["queries"][0]["states"]
        if kind == "history":
            limits = [q["limit"] for q in spec["queries"]]
            require(all(q["states"] == initial for q in spec["queries"]))
        else:
            limits = [0, 1, 3, 8, 9, 10, 13, 14, 15, 87, 4097]
            wants = [reference(units, wires, initial, t, Counter()) for t in limits]
        jobs.append(dict(devices=units, wires=wires, states=initial, limits=limits))
        expected.append(wants)
        groups.append(kind)
    code = json.loads(subprocess.check_output(["node", "-e", emit], input=encode(jobs), cwd=HERE))
    text = []
    for i, body in enumerate(code):
        text.extend([f"#define block0 body{i}", f"#define id4_prefix prefix{i}", body, "#undef block0",
                     "#undef id4_prefix"])
    text.append("static const Board boards[]=" + group(declaration(i, j) for i, j in enumerate(jobs)) + ";")
    return "\n".join(text) + "\n", groups, expected


def verify(lines, groups, expected):
    rows = iter(lines.splitlines())
    calls = Counter()
    totals = Counter()
    for i, suite in enumerate(expected):
        for j, want in enumerate(suite):
            r = list(map(int, next(rows).split()))
            require(r[:3] == [i, j, want["elapsed"]], i, j, r[:3])
            full = []
            for s, hit in zip(want["states"], want["hits"], strict=True):
                full.extend([s["pc"], s["regs"], s["flags"], pack(s["ram"]), int(hit)])
            require(r[6:] == full + want["counts"], i, j, r[6:], full, want["counts"])
            if want["elapsed"] > 65536:
                require(r[4] and r[5], i, j)
            calls[groups[i]] += 1
            totals["states"] += len(want["states"])
            totals["tail_clocks"] += r[2] - r[3]
            totals["compiled"] += r[4]
            totals["folded"] += r[5]
            totals["public"] += any(map(int, want["hits"]))
            totals["wide"] += max(want["counts"]) > 0xffffffff
            totals["max_wire_count"] = max(totals["max_wire_count"], *want["counts"])
    require(next(rows, None) is None)
    require(totals["wide"] and totals["public"] and totals["tail_clocks"])
    return dict(networks=len(groups), calls=calls, work=totals, transcript=hashlib.sha256(lines).hexdigest())


def check(seed):
    header, groups, expected = prepare(seed)
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        (folder / "trials.h").write_text(header)
        binary = folder / "trial"
        outputs = []
        for flags in [["-O3"], ["-O1", "-g", "-fno-omit-frame-pointer", "-no-pie",
                              "-fsanitize=address,undefined", "-fno-sanitize-recover=all"]]:
            subprocess.run([os.environ.get("CC", "gcc"), "-std=c17", "-Wall", "-Wextra", "-Wpedantic",
                            "-Werror", "-I", folder, "-I../native", "-I../../fabric", *flags,
                            "native.c", "-o", binary], cwd=HERE, check=True)
            outputs.append(subprocess.check_output([binary], env=dict(os.environ, ASAN_OPTIONS="detect_leaks=0")))
        require(outputs[0] == outputs[1])
        print(json.dumps(verify(outputs[0], groups, expected), indent=2, sort_keys=True))


if __name__ == "__main__":
    check((HERE / "SEED").read_text().strip())
