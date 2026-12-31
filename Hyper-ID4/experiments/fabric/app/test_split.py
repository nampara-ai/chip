import random
import sys
import subprocess
from pathlib import Path

from server import solve

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "reference/ID4-3G/verify"))
from id4 import CPU, pack


def check(ok, *values):
    if not ok:
        raise ValueError(values)


def verify(plan, binary):
    durations = plan["durations"]
    cue = plan["cue"]
    rounds = plan["rounds"]
    measured = solve(plan, binary)
    time = 0
    pulse = cue
    expected = []
    for lap in range(1, rounds+1):
        for i, seconds in enumerate(durations):
            time += seconds
            while cue and pulse < time:
                expected.append([24*pulse, i, lap, 0, 1, i])
                pulse += cue
            tied = pulse == time
            if tied:
                pulse += cue
            successor = (i+1) % len(durations)
            if successor == 0 and lap == rounds:
                successor = 15
            expected.append([24*time, i, lap, 1, int(tied), successor])
    check(measured["events"] == expected, plan)
    check(measured["routed"] == len(durations)*rounds and measured["rate"] == 24, plan)
    check(sum(measured[k] for k in ("native", "certified", "scalar", "folded")) >= 48*time, plan)
    return len(expected), sum(e[3] and e[4] for e in expected)


def check_rom(binary):
    rom = subprocess.check_output([binary, "--rom"])
    check(len(rom) == 256 and rom == rom[:32]*8)
    cpu = CPU()
    cases = [(x, 1+(x%12), x%(1+x%12)) for x in range(65536)]
    cases.extend((1, n, j) for n in range(1, 13) for j in range(n))
    for x, n, index in cases:
        offset = 16-n
        start = (x%8)*32
        cpu.pc = start
        cpu.r = [x%16, 1, 0, offset]
        cpu.flags = x%16
        cpu.ram = [(x >> (4*i))&15 for i in range(4)] + [15, 13, offset+index] + [7]*9
        high = tuple(cpu.ram[5:])
        for t in range(1, 25):
            op = rom[cpu.pc]
            cpu.step(op)
            check((op == 0xc3) == (t == 24), x, n, index, t)
        check(cpu.pc == (start+32)%256 and pack(cpu.ram[:4]) == (x-1)%65536, x)
        check(cpu.ram[4] == (index+1)%n and tuple(cpu.ram[5:]) == high, n, index)
        check(cpu.r[1:] == [1, 0, offset])
    print(f"split ISA frames={len(cases)} input_words=65536 successors=78")


def main():
    binary = Path(sys.argv[1]).resolve()
    check_rom(binary)
    runs = events = ties = 0
    cases = [([65535, 20865], 1, 1), ([1], 99, 0), ([4, 2], 12, 2), ([5, 2, 7, 1], 3, 13)]
    for x in (1, 15, 16, 17, 255, 256, 257, 4095, 4096, 4097, 65535):
        for cue in (0, x, x-1, min(65535, x+1)):
            cases.append(([x], 1, cue))
    rng = random.Random(72130499)
    for _ in range(96):
        ds = [rng.randint(1, 330) for _ in range(rng.randint(1, 12))]
        cases.append((ds, rng.randint(1, 12), rng.randint(0, 999)))
    for ds, laps, cue in cases:
        n, m = verify(dict(durations=ds, rounds=laps, cue=cue), binary)
        runs += 1
        events += n
        ties += m
    check(ties > 0)
    for ds, laps, cue in [([], 1, 0), ([0], 1, 0), ([True], 1, 0), ([65536], 1, 0),
                          ([65535], 2, 0), ([1]*13, 1, 0), ([1], 100, 0), ([1], 1, 65536)]:
        try:
            solve(dict(durations=ds, rounds=laps, cue=cue), binary)
        except ValueError:
            continue
        raise ValueError("invalid session accepted")
    print(f"split sessions={runs} alarm_rows={events} ties={ties} malformed=8")


if __name__ == "__main__":
    main()
