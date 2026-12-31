import csv
import json
import re
import statistics
import sys
from pathlib import Path

names = ["direct", "specialized", "dispatch", "parts", "whole"]
integer = re.compile(r"[0-9]+")
header = ["round", "mode", "requests", "transfers", "setup_ns", "execution_ns"]


def require(ok):
    if not ok:
        raise ValueError("invalid native record")


def check(rows, size, transfers):
    require(len(rows) == 55)
    values = {name: [] for name in names}
    for i, row in enumerate(rows):
        turn = i // 5
        name = names[(turn+i) % 5]
        require(len(row) == 6 and row[1] == name)
        require(all(integer.fullmatch(x) for j, x in enumerate(row) if j != 1))
        require([int(row[j]) for j in [0, 2, 3]] == [turn, size, transfers])
        setup, work = map(int, row[-2:])
        require(work > 0)
        if turn:
            values[name].append((setup, work, setup+work))
    return values


def analyze(path):
    record = Path(__file__).with_name("checks.txt").read_text().splitlines()[-1]
    match = re.fullmatch(r"layouts=(\d+) methods=5 beats=100000 transfers=(\d+)", record)
    require(match)
    n, transfers = map(int, match.groups())
    require(n == 16 and transfers > 0)
    with open(path, newline="") as f:
        reader = csv.reader(f)
        require(next(reader) == header)
        rows = list(reader)
    values = check(rows, n, transfers)
    rejected = 0
    for j in range(6):
        for i in [0, 25, 54]:
            wrong = [r[:] for r in rows]
            wrong[i][j] = "x" if j in (1, 4) else "0" if j == 5 else str(int(wrong[i][j])+1)
            try:
                check(wrong, n, transfers)
            except ValueError:
                rejected += 1
            else:
                raise ValueError("missed corrupted row")
    out = dict(batch=n, measured=10, controls=rejected, median_ns={})
    for name, runs in values.items():
        setup, work, total = zip(*runs)
        med = statistics.median
        out["median_ns"][name] = dict(setup=med(setup), work=med(work), total=med(total),
                                      per_request=med(work)/n, low=min(work)/n, high=max(work)/n)
    return out


if __name__ == "__main__":
    print(json.dumps(analyze(sys.argv[1]), indent=2))
