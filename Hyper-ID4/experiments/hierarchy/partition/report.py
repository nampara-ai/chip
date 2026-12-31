import csv
import io
import statistics
import sys
from collections import defaultdict
from pathlib import Path

columns = "clocks,trial,method,wall_ns,cpu_ns,mapper_wall_ns,scalar,folded,queries"
methods = ("synchronous", "flat", "mapped", "folded")
horizons = (128, 4096, 65536, 10**15+123)


def require(x):
    if not x:
        raise ValueError("inconsistent timing ledger")


def check(rows):
    summary = defaultdict(list)
    index = 0
    for t in horizons:
        for j in range(8):
            for k in range(4):
                mode = (j+k) % 4
                if t == horizons[-1] and mode != 3:
                    continue
                require(index < len(rows))
                row = rows[index]
                index += 1
                require(len(row) == 9 and row[:3] == [str(t), str(j), methods[mode]])
                wall, cpu, build, work, folded, queries = map(int, row[3:])
                require(0 < wall and 0 < cpu and 0 <= build <= wall)
                require((build > 0) == (mode >= 2))
                require(work > 0 and folded >= 0 and queries >= 0)
                require((queries > 0) == (mode != 0))
                require(mode == 3 or folded == 0)
                require(work + folded >= 30*t)
                if mode != 1:
                    require(work + folded == 30*t)
                if mode == 3 and t >= 4096:
                    require(folded > 0 and queries < 1000)
                if j:
                    summary[t, methods[mode]].append((wall, cpu, build, work, folded, queries))
    require(index == len(rows))
    for samples in summary.values():
        require(len(samples) == 7 and len({v[3:] for v in samples}) == 1)
    return summary


def report(data):
    lines = io.StringIO(data)
    require(lines.readline().strip() == columns)
    rows = list(csv.reader(lines))
    summary = check(rows)
    for i, value in enumerate(("0", "1", "flat", "0", "-1", "1", "1", "1", "1")):
        bad = [rows[0].copy(), *rows[1:]]
        bad[0][i] = value
        try:
            check(bad)
        except ValueError:
            continue
        raise ValueError("undetected control")
    print(columns.replace("trial,", ""))
    for (t, mode), samples in sorted(summary.items()):
        print(t, mode, *map(statistics.median, zip(*samples)), sep=",")


if __name__ == "__main__":
    report(Path(sys.argv[1]).read_text())
