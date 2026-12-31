import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from timing import HERE, FLAGS, IMAGES, CASES, monitor, validate


def emitted_bodies(directory):
    exe = directory / "ops"
    subprocess.run(["gcc", *FLAGS, HERE / "ops.c", "-ldl", "-lm", "-o", exe], check=True)
    return subprocess.check_output([exe], text=True).split(chr(0))[:-1]


def registers(lines, bodies):
    out = []
    regs = "(r0 | (r1<<4) | (r2<<8) | (r3<<12))"
    for line in lines:
        if line.strip() == "(void)w;":
            out.extend([line, "    uint32_t f=s.flags, pc=s.pc;",
                        "    uint64_t ram=s.ram;",
                        "    uint32_t r0=s.regs&15, r1=(s.regs>>4)&15, r2=(s.regs>>8)&15, r3=s.regs>>12;"])
        elif entry := re.search(r"s.pc = (\d+);", line):
            pc = int(entry[1])
        elif step := re.search(r"id4_step\(s,(\d+)\)", line):
            ins = int(step[1])
            target = (pc + ((ins & 15) ^ 8) - 8) % 256
            jump = (pc + 1) % 256
            if ins >= 240:
                jump = target
            elif ins >= 208:
                jump = f"(f & {1 if ins < 224 else 2}) ? {target} : {jump}"
            out.extend([bodies[ins], f"    pc = {jump};"])
        elif line.strip() == "r.state = s;":
            out.append("    r.state = (Id4State){ram," + regs + ",pc,f};")
        else:
            out.append(line.replace("s.pc", "pc").replace("s.regs", regs).replace("s.ram", "ram").replace("s.flags", "f"))
    return out


def generate(directory, use_registers):
    src = HERE / "paired.c"
    exe = directory / "targets"
    subprocess.run(["gcc", *FLAGS, "-DWITNESS", src, "-o", exe], check=True)
    out = subprocess.check_output([exe], text=True, input="\n".join(IMAGES.values()))
    watches = [tuple(map(int, s.split())) for s in out.splitlines()] + [(198,)] * 2
    emit = emitted_bodies(directory) if use_registers else None
    bodies = []
    initializers = []
    for i, ((name, mode), values) in enumerate(zip(CASES[:-1], watches, strict=True)):
        op = values[0]
        init = f"{{.op_mask=255,.op_value={op}"
        cond = "1"
        if not mode:
            ram, regs, pc, flags = values[1:]
            init += f",.mask={{UINT64_MAX,65535,255,15}},.value={{{ram}ULL,{regs},{pc},{flags}}}"
            cond = f"s.pc == {pc} && s.regs == {regs} && s.ram == {ram}ULL && s.flags == {flags}"
        initializers.append(init + "}")
        lines = []
        for line in monitor(i, IMAGES[name]).splitlines():
            observed = re.search(r"match\(s,(\d+),w\)", line)
            if observed:
                if int(observed[1]) != op:
                    continue
                line = line.replace(observed[0], cond)
            lines.append(line)
            if line.startswith("static Id4Run"):
                lines.append("    (void)w;")
        if emit:
            lines = registers(lines, emit)
        bodies.append("\n".join(lines))
    names = ",".join(f"run{i}" for i in range(len(bodies)))
    lines = [*bodies, "static Monitor monitors[] = {" + names + "};",
             "static const Id4Watch watches[] = {" + ",".join(initializers) + "};"]
    (directory / "specialized.h").write_text("\n".join(lines) + "\n")
    test = directory / "paired"
    subprocess.run(["gcc", *FLAGS, "-finline-limit=16000", "-I", directory, src,
                    HERE / "events.c", "-o", test], check=True)
    return test


def summarize(rows):
    result = {}
    for key in ("wall", "cpu"):
        for m in (0, 1):
            samples = [r[key] / r["n"] for r in rows if r["events"] == m]
            if len(samples) != 7 or min(samples) <= 0:
                raise ValueError("bad batch")
            result[f"{key}_{'events' if m else 'specialized'}_ns"] = statistics.median(samples)
    return result


def main():
    if len(sys.argv) == 2:
        study = json.loads(Path(sys.argv[1]).read_text())
        for (name, mode), record in zip(CASES[:-1], study["results"], strict=True):
            order = [k ^ (j & 1) for j in range(7) for k in range(2)]
            if [r["events"] for r in record["raw"]] != order or record != dict(
                    name=name, mode=mode, raw=record["raw"], **summarize(record["raw"])):
                raise ValueError(name)
        print("verified paired timings", len(study["results"]))
        return
    if len(os.sched_getaffinity(0)) != 1 or os.getenv("OMP_NUM_THREADS") != "1":
        raise SystemExit("Bind one logical CPU and set OMP_NUM_THREADS=1")
    messages = []
    rows = [[] for _ in CASES[:-1]]
    initial = json.loads((HERE / "results/timing.json").read_text())["results"]
    for (name, mode), row in zip(CASES[:-1], initial[:-1], strict=True):
        validate(row)
        if (row["name"], row["mode"]) != (name, mode):
            raise ValueError(name)
        messages.append(" ".join([IMAGES[name], *(str(row[k]) for k in ("elapsed", "hits", "ram", "regs", "pc", "flags"))]))
    with tempfile.TemporaryDirectory() as tmp:
        ts = time.monotonic_ns()
        use_registers = os.getenv("EVENT_BACKEND") == "registers"
        binary = generate(Path(tmp), use_registers)
        build = time.monotonic_ns() - ts
        out = subprocess.check_output([binary], input="\n".join(messages), text=True)
    for line in out.splitlines():
        i, m, n, cpu, wall = map(int, line.split())
        rows[i].append(dict(events=m, n=n, cpu=cpu, wall=wall))
    records = [dict(name=name, mode=mode, raw=r, **summarize(r)) for (name, mode), r in zip(CASES[:-1], rows, strict=True)]
    result = dict(cpu_id=list(os.sched_getaffinity(0))[0], build_ns=build, results=records)
    if use_registers:
        result["backend"] = "v3.8 opcode emitter"
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
