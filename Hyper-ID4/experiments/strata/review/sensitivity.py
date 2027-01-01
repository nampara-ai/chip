import json
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
calendar = "native/calendar.hpp"
variants = [
    (calendar, "native", "a.cost(before);", "a.cost(before)+1;", "guest summary charge"),
    (calendar, "native", "&&before<a.capacity", "", "full mark"),
    (calendar, "native", "s.deliveries[j]++;", "s.deliveries[j]+=2;", "delivery count"),
    (calendar, "native", "s.calls+=(s.calls-last.calls)*copies;", "s.calls+=0;", "cycle charges"),
    (calendar, "native", "packet[11]=stamp", "packet[11]=0", "return origin"),
    ("web/return.js", "selector", "if(p.bus!==a)", "if(false)", "bus guard"),
    ("web/return.js", "selector", "n*counts[j]", "(n+1n)*counts[j]", "reused count"),
    ("web/economics.js", "selector", "result.work.lead=trial.work.lead", "result.work.lead=0n", "wide anchor"),
    ("web/hierarchy.js", "hierarchy", "z.counts[c.id]+=c.count(stop)", "z.counts[c.id]+=c.count(stop+1n)", "right boundary"),
    ("web/stream.js", "hierarchy", "h=(initial+BigInt(edge.phase))%d", "h=0n", "pulse offset"),
    ("web/stream.js", "hierarchy", "n*v.rounds;", "(n+1n)*v.rounds;", "period rounds"),
    ("web/stream.js", "hierarchy", "power.advance(base(0,0,x),n)", "power.advance(base(0,0,x),n+1n)", "period exponent"),
    ("web/stream.js", "hierarchy", "lap.select(1n+j%v.pulses)", "1n+lap.select(1n+j%v.pulses)", "pulse location")
]


def command(*args):
    return subprocess.run(args, cwd=base, text=True, capture_output=True, timeout=90)


report = []
with tempfile.TemporaryDirectory() as d:
    tree = Path(d)
    base = tree / "experiments" / "strata"
    build = tree / "build"
    build.mkdir()
    (build / "cadence").symlink_to(root.parents[1] / "build" / "cadence", target_is_directory=True)
    for part in ["web", "lab", "native", "tests"]:
        shutil.copytree(root / part, base / part)
    shutil.copyfile(root / "Native.mk", base / "Native.mk")
    for part in ["mosaic", "foundry", "cadence", "continuity"]:
        (base.parent / part).symlink_to(root.parent / part, target_is_directory=True)

    def compile_engine():
        (build / "strata" / "strata.node").unlink(missing_ok=True)
        p = command("make", "-f", "Native.mk", "engine")
        if p.returncode:
            raise ValueError(p.stderr)

    compile_engine()
    for name in ("native", "selector", "hierarchy"):
        command("node", "tests/" + name + ".js").check_returncode()
    native_dirty = False
    for source, suite, old, new, description in variants:
        path = base / source
        text = path.read_text()
        if text.count(old) != 1:
            raise ValueError(description)
        path.write_text(text.replace(old, new))
        if source == calendar or native_dirty:
            compile_engine()
            native_dirty = source == calendar
        trial = command("node", "tests/" + suite + ".js")
        path.write_text(text)
        if trial.returncode == 0:
            raise ValueError("missed " + description)
        if "AssertionError" in trial.stderr:
            reason = "assertion"
        elif "RangeError: ordinal mismatch" in trial.stderr:
            reason = "ordinal check"
        else:
            raise ValueError((description, trial.stderr[:500]))
        report.append([description, suite, reason])
    for name in ("native", "selector", "hierarchy"):
        command("node", "tests/" + name + ".js").check_returncode()
print(json.dumps(report, separators=(",", ":")))
