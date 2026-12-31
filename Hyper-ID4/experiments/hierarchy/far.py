import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "events"))
from distant import ROOT, Timeline, U64, check, require
from mixed import Timer


def timer_cases(timer):
    for target in (6, 4, 2):
        word = target << 36
        upper = 14 << 36
        watches = [((0, 0, 0, upper), (0, 0, 0, word), 240, 192),
                   ((1, 14, 1, upper | 0x111111111), (1, target, 0, word | 0x111111111), 248, 200),
                   ((0, 0, 0, 15 << 36), (0, 0, 0, word), 240, 192)]
        stop = timer.ticks((8-target)*timer.weights[9]) + 58
        rows = []
        for start in (0, 3, 6, 8, 17, 101, stop//3, stop-100, stop-1):
            for limit in (stop-start-1, stop-start, stop-start+1, U64):
                rows.append((start, (*timer.state(start), limit), timer.expected(stop, start, limit)))
        yield watches, stop, rows


def carry_cases(model):
    for _, watches in model.watches():
        schedule = model.schedule(watches)
        yield watches, schedule, list(model.queries(schedule))


def evaluate(binary, name, model, policy):
    sets = list(timer_cases(model) if name == "timer" else carry_cases(model))
    stream = [len(model.code), *model.code, policy, len(sets)]
    tests = []
    for watches, schedule, rows in sets:
        stream.append(len(watches))
        for m, v, a, b in watches:
            stream.extend([*m, *v, a, b])
        stream.append(len(rows))
        for j, (start, args, expected) in enumerate(rows):
            fuel = j * 29 % 113
            stream.extend([*args, fuel])
            tests.append((start, expected, schedule, fuel))
    data = " ".join(map(str, stream)) + "\n"
    out = subprocess.check_output([binary], input=data, text=True).splitlines()
    summary = dict(zip("calls hits evictions builds powers bindings certificates failures nodes".split(),
                       map(int, out.pop().split()), strict=True))
    require(summary["builds"] == 1 and summary["calls"] == 3 * len(tests), name, summary)
    jumps, paused, maximum, high, ordinary = 0, 0, 0, 0, 0
    for (start, expected, schedule, fuel), row in zip(tests, out, strict=True):
        values = tuple(map(int, row.split()))
        require(len(values) == 27, row)
        a, b, c = values[:9], values[9:18], values[18:]
        check(a, expected, 65536)
        check(b, model.expected(schedule, start, b[4]), fuel)
        require(b[4] == a[4] or b[7] + b[8] == fuel, row)
        check(c, (*a[:4], a[4]-b[4], a[5] if not b[5] else 0), 65536)
        jumps += bool(a[6])
        paused += 0 < b[4] < a[4]
        high += a[4] > 10**12
        maximum += a[4] == U64 and a[5] != 0
        ordinary = max(ordinary, a[7])
    print(json.dumps(dict(name=name, policy=policy, queries=len(tests), jumps=jumps, paused=paused,
                          over_trillion=high, last_clock_hits=maximum, max_scalar=ordinary, **summary)), flush=True)


def main():
    binary = Path(sys.argv[1]).resolve()
    images = json.loads((ROOT / "tests/weighted.json").read_text())
    for key, offset, digits, sub, duplicate in (("ram64", 0, 16, False, False),
                                                ("borrow64", 0, 16, True, False),
                                                ("borrow44", 3, 11, True, False),
                                                ("counter32", 0, 8, False, False),
                                                ("ram64", 0, 16, False, True)):
        model = Timeline(bytes.fromhex(images[key]), offset, digits, sub, duplicate)
        model.validate()
        for policy in (0, 2):
            evaluate(binary, key + ("_double" if duplicate else ""), model, policy)
    timer = Timer()
    timer.validate()
    for policy in (0, 2):
        evaluate(binary, "timer", timer, policy)


if __name__ == "__main__":
    main()
