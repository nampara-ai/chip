import csv
import hashlib
import statistics
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE.parents[2] / "reference/ID4-3G/verify"))
from id4 import CPU

H = 16384
MASK = (1 << 64) - 1
METHODS = ("direct", "flat", "group", "fold", "adapt")
LEVELS = (-1, *range(8, -1, -1))
COLUMNS = "last,k,round,method,wall_ns,cpu_ns,setup_ns,calls,signals,routes,queries,replays,scalar,native,certified,folded,end".split(",")


def require(x, *where):
    if not x:
        raise ValueError(where)


def mix(x):
    x = (x ^ (x >> 30))*0xbf58476d1ce4e5b9 & MASK
    x = (x ^ (x >> 27))*0x94d049bb133111eb & MASK
    return x ^ (x >> 31)


def fingerprint(states):
    h = None
    for pc, regs, flags, ram in states:
        value = mix(mix(ram ^ 0x9e3779b97f4a7c15) ^ mix(regs | pc << 16 | flags << 24))
        h = value if h is None else mix(h ^ value)
    return f"{h:016x}"


def analytical():
    stores = {}
    for j in range(H//5+1):
        tick = 3+5*j+3*(j//16)
        if tick <= H:
            stores[tick] = (j & 240) | ((j+1) & 15)
    arrivals = {k: [t for t, u in stores.items() if k >= 0 and (u & (1<<k)-1) == (1<<k)-1]
                for k in LEVELS}
    count = len(stores) + 2*sum((H+1)//(3*m+4) for m in range(1, 7))
    return stores, arrivals, count


def replay(binary):
    data = subprocess.check_output([binary, "--oracle"])
    rows = iter(data.splitlines())
    stores, arrivals, count = analytical()
    clocks = [CPU() for _ in range(13)]
    for i, clock in enumerate(clocks):
        clock.r[1] = 1
        if i:
            clock.ram[0] = i-1
            clock.ram[1] = (i+1)//2
    images = [bytes.fromhex("b0 11 c0 e2 fc b1 11 c1 f8")] + [bytes.fromhex("b1 21 d2 fe b0 11 c0 f9")]*12
    snapshots = {}
    routes = 0
    for t in range(1, H+1):
        updates = []
        for i, (clock, image) in enumerate(zip(clocks, images)):
            op = image[clock.pc]
            clock.step(op)
            if op == 0xc0:
                routes += 1
                if i:
                    dest = clocks[((i-1)^1)+1]
                    updates.append((dest, 1+4*clock.ram[0]))
                else:
                    require(stores.get(t) == clock.ram[1]*16+clock.ram[0], t)
                    clock.ram[2] = (1-clock.r[0]) % 16
            elif not i:
                require(t not in stores)
        for dest, delta in updates:
            dest.ram[0] = (dest.ram[0]+delta) % 16
        if t in stores or t == H:
            snapshots[t] = routes, [x.state() for x in clocks]
    require(routes == count)
    checked = 0
    for k, ticks in arrivals.items():
        timeline = ticks if ticks and ticks[-1] == H else [*ticks, H]
        for t in timeline:
            routes, states = snapshots[t]
            want = [k, t, routes]
            for i, state in enumerate(states):
                want.extend((*state, 1 << (k+1) if not i and ticks and t <= ticks[-1] else 0))
            require(list(map(int, next(rows).split())) == want, k, t)
            checked += 1
    require(next(rows, None) is None)
    print(f"boundaries={checked} instructions={13*H} routes={count} end={fingerprint(snapshots[H][1])} sha256={hashlib.sha256(data).hexdigest()}")


def verify(rows, audit, end):
    _, arrivals, routed = analytical()
    result = defaultdict(list)
    loops = 1 if audit else 6
    require(len(rows) == 20*loops*5)
    idx = 0
    for case in range(20):
        k = LEVELS[case//2]
        last = case % 2
        ticks = arrivals[k]
        for trial in range(loops):
            for pos in range(5):
                method = METHODS[(case+trial+pos)%5]
                row = rows[idx]
                idx += 1
                require(row[:4] == list(map(str, (last, k, trial, method))) and row[-1] == end, idx)
                wall, cpu, setup, calls, signals, routes, q, r, s, n, c, f = values = tuple(map(int, row[4:-1]))
                require(min(values) >= 0 and calls == len(ticks)+(not ticks or ticks[-1] != H), idx)
                require(signals == len(ticks) and routes == routed, idx)
                if audit:
                    require(wall == cpu == setup == 0)
                else:
                    require(wall and cpu and setup <= wall and bool(setup) == (method != "direct"))
                if method == "direct":
                    require(not (q or r or n or c or f) and s == 13*H)
                else:
                    require(q >= calls*13 and r <= q and s+n+c+f >= 13*H and f <= 13*H)
                    require(r or s+n+c+f == 13*H)
                    require(method != "group" or not f)
                result[last, k, method].append(values)
    for values in result.values():
        require(len({v[3:] for v in values}) == 1)
    return result


def report(path, audit, expected):
    end = Path(expected).read_text().split("end=")[1].split()[0]
    with open(path) as handle:
        lines = csv.reader(handle)
        require(next(lines) == COLUMNS)
        rows = list(lines)
    result = verify(rows, audit, end)
    bad_values = (1, 0, 1, "flat", -1, -1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, "damaged")
    for i, val in enumerate(bad_values):
        trial = [rows[0].copy(), *rows[1:]]
        trial[0][i] = str(val)
        try:
            verify(trial, audit, end)
        except ValueError:
            continue
        raise ValueError(("undetected damage", i))
    print(f"verified {len(rows)} samples and {len(bad_values)} ledger controls", file=sys.stderr)
    if not audit:
        print("last,k,method,"+",".join(COLUMNS[4:-1]))
        for key, samples in result.items():
            print(*key, *map(statistics.median, zip(*samples[1:])), sep=",")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "oracle":
        replay(str(Path(sys.argv[2]).resolve()))
    elif len(sys.argv) == 4 and sys.argv[1] in ("audit", "times"):
        report(sys.argv[2], sys.argv[1] == "audit", sys.argv[3])
    else:
        raise SystemExit("verify.py oracle BINARY | {audit,times} CSV ORACLE_RECORD")
