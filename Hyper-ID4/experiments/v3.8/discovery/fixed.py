import json
import random
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from driver import ROOT, digest, library, sample
sys.path.insert(0, str(ROOT / "reference/ID4-3G/verify"))
from id4 import CPU


def run(cpu, rom, clocks):
    for _ in range(clocks):
        cpu.step(rom[cpu.pc])
    return cpu.state()


def inspect(record, engine, executable):
    rom = bytes.fromhex(record["hex"]).ljust(256, b"\0")
    head, setup, length = (record[k] for k in ("head", "reset_cost", "price_base"))
    assert record["prices"] == [length] and record["direction"] == "left"
    rng = random.Random(int.from_bytes(rom, "big"))
    maximum = 2**64 - 1
    stops = set(range(setup + 3*length + 1)) | {10**9, 10**12, maximum}
    stops.update(maximum - i for i in range(length + 1))
    stops.update(rng.randrange(2**64) for _ in range(256))
    stops = sorted(stops)
    first = [rng.randrange(t+1) for t in stops]
    required = sorted(set(first + stops))
    visits = [max(0, (t-setup)//length-1) for t in required]
    data = [record["width"], record["initial"], record["feedback_mask"], len(visits), *visits]
    result = subprocess.check_output([executable], input=" ".join(map(str, data)), text=True)
    period, scan, *words = map(int, result.split())
    assert len(words) == len(required)
    encode = [int(f"{x:04b}"[::-1], 2) for x in range(16)]
    answers = {}
    for t, word in zip(required, words):
        cpu = CPU()
        if t < setup + length:
            answers[t] = run(cpu, rom, t)
            continue
        run(cpu, rom, setup)
        assert cpu.pc == head
        for i, lane in enumerate(record["lanes"]):
            cpu.ram[lane] = encode[(word >> (4*i)) & 15]
        run(cpu, rom, length-1)
        assert cpu.pc != head
        run(cpu, rom, 1)
        assert cpu.pc == head
        answers[t] = run(cpu, rom, (t-setup) % length)
    cpu = CPU()
    prefix = setup + 3*length
    for t in range(prefix + 1):
        assert answers[t] == cpu.state()
        run(cpu, rom, 1)
    starts, budgets, edited = [], [], []
    for pc in range(256):
        cpu = CPU()
        cpu.pc = pc
        cpu.r = [rng.randrange(16) for _ in range(4)]
        cpu.ram = [rng.randrange(16) for _ in range(16)]
        cpu.flags = pc % 16
        starts.append(cpu.state())
        clocks = rng.randrange(256, 1537)
        budgets.append(clocks)
        edited.append(run(cpu, rom, clocks))
    engine.prepare(rom, len(rom), 1)
    try:
        direct, metrics, *_ = sample(engine, stops)
        assert direct == [answers[t] for t in stops]
        rounds = (maximum-setup)//length - 1
        assert metrics == [rounds, rounds*length] + [0]*7, metrics
        middle, *_ = sample(engine, first)
        assert middle == [answers[t] for t in first]
        final, *_ = sample(engine, [t-f for t, f in zip(stops, first)], middle)
        assert final == direct
        changed, *_ = sample(engine, budgets, starts)
        assert changed == edited
    finally:
        engine.drop()
    return dict(name=record["name"], layout=record["layout"], head=head, cost=length,
                period=period, second_walk=scan, stops=len(stops), splits=len(final),
                scalar_prefix=prefix+1, edited=len(edited), maximum=answers[maximum],
                one_billion=answers[10**9], maximum_rounds=rounds, maximum_debit=rounds*length,
                sha256=digest([stops, direct, first, middle, starts, budgets, changed]))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions")
    subprocess.run(["sha256sum", "-c", "--quiet", HERE.parent / "FROZEN.sha256"], cwd=ROOT, check=True)
    records = json.loads((ROOT / "experiments/v3.7/unseen.json").read_text())
    with TemporaryDirectory() as tmp:
        engine = library()
        executable = Path(tmp) / "walk"
        subprocess.run(["gcc", "-std=c17", "-O3", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                        HERE / "walk.c", "-o", executable], check=True)
        checked = [inspect(record, engine, executable) for record in records if record["family"] == "serial_fixed"]
    assert {r["layout"] for r in checked} == {"wrap", "relay"}
    print(json.dumps(checked, indent=2, sort_keys=True))
