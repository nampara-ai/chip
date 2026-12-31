from bisect import bisect_right
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
import subprocess

from distance import Distance, HERE, reference, encode, require
from images import FAMILIES, image, stream
from study import check, requests


class Decoder:
    def __init__(self, d):
        self.model = d
        self.marker = 15, d.ready[15]
        self.restart_charge = d.edges[15][d.ready[15]][1][1]
        self.sorted = [sorted(range(16), key=lambda x: table[x][1]) for table in d.rank]
        self.cut = [[table[x][1] for x in order] for order, table in zip(self.sorted, d.rank, strict=True)]
        self.hit = d.visible[1] + 5 * d.stop + 4 if d.visible else None

    def run(self, target, stats):
        d = self.model
        t = min(target, self.hit) if self.hit is not None else target
        partial, wraps = 0, 0
        if t <= d.head[1]:
            remaining = d.head[1] - t
        else:
            wraps, fragment = divmod(t - d.head[1], d.period[1])
            if fragment < self.restart_charge:
                partial = fragment
                remaining = 0
            else:
                wraps += 1
                remaining = d.period[1] - fragment
        current = (d.restart if wraps else d.initial).copy()
        last = self.marker if wraps else None
        lookups = 0
        for i in reversed(range(16)):
            if remaining < d.rank[i][current[i]][1]:
                pos = bisect_right(self.cut[i], remaining)
                lookups += 1
                require(0 < pos < 16)
                prior = self.sorted[i][pos]
                span = d.edges[i][prior][1][1]
                gap = self.cut[i][pos] - remaining
                if gap < span:
                    require(partial == 0)
                    partial = gap
                    remaining += gap
                    chosen = prior
                else:
                    chosen = self.sorted[i][pos - 1]
                if chosen != current[i]:
                    u = d.inverse[i][chosen]
                    current[:i + 1] = d.edges[i][u][0]
                    last = i, u
            remaining -= d.rank[i][current[i]][1]
            require(remaining >= 0)
        require(remaining == 0)
        charge = tuple(h + wraps * p - r for h, p, r in zip(d.head, d.period, d.distance(current), strict=True))
        require(charge[1] + partial == t and (last is None) == (charge[0] == 0))
        state = deepcopy(d.state)
        for i, digit in enumerate(current):
            state["ram"][d.rows[i]["digit"]] = digit
        if last is not None:
            i, u = last
            end, _, flags = d.edges[i][u]
            state["regs"] = (state["regs"] & 65520) | end[-1]
            state["flags"] = flags
        q = reference(d.board["devices"], d.board["wires"], [state], partial, stats)
        require(q["elapsed"] == partial)
        q["elapsed"] += charge[1]
        q["counts"] = [x + y for x, y in zip(q["counts"], charge[2:], strict=True)]
        q["hits"] = list(map(int, q["hits"]))
        require(bool(q["hits"][0]) == (self.hit is not None and t == self.hit))
        return (q, charge[0], partial), lookups


def cases(d, rng):
    wide = (1 << 1024) + rng.getrandbits(256)
    marker = d.head[1] + wide * d.period[1]
    restart = marker + d.edges[15][d.ready[-1]][1][1]
    anchors = {d.head[1], marker, restart}
    for i in range(16):
        offset = sum(5 + int(r["direct"] is not None) for r in d.rows[:i]) + 4
        anchors.add(d.distance(d.initial[:i])[1] + offset)
        anchors.add(restart + d.distance(d.restart[:i])[1] + offset)
    return {p + k for p in anchors for k in (-1, 0, 1) if p + k >= 0}


def study(seed):
    summary = Counter()
    refs = Counter()
    stats = Counter()
    tasks = []
    expect = []
    digest = sha256()
    histogram = Counter()
    for family in FAMILIES:
        for index in range(8):
            board, states, rows, stop = image(seed, family, index)
            task = dict(board=board, profiles=[])
            familiar = stream(seed, family + "/budgets", index)
            for j, start in enumerate(states):
                model = Distance(board, start, rows, stop)
                direct = Decoder(model)
                primary = {int(n) for k, n in requests(model, familiar) if k.startswith("run")}
                more = stream(seed, family + "/direct/" + str(j), index)
                targets = sorted(primary | cases(model, more))
                task["profiles"].append(dict(start=start, requests=[["runBig", str(t)] for t in targets]))
                for t in targets:
                    truth, lookups = direct.run(t, stats)
                    require(0 <= lookups <= 16)
                    histogram[lookups] += 1
                    if t in primary:
                        require(model.query("runBig", t, refs) == truth)
                        summary["bisection"] += 1
                    if truth[0]["elapsed"] > (1 << 1024):
                        summary["long"] += 1
                    if truth[0]["hits"][0]:
                        summary["public"] += 1
                    summary["partial"] += int(truth[2] > 0)
                    digest.update(encode(truth) + b"\n")
                    expect.append(truth)
            tasks.append(task)
    answers = json.loads(subprocess.check_output(["node", HERE / "run.js"], input=encode(tasks), timeout=120))
    replies = [q for board in answers for row in board for q in row["answers"]]
    for got, truth in zip(replies, expect, strict=True):
        check(got, truth)
        summary["checked"] += 1
    return dict(seed=seed, summary=summary, lookups=histogram, direct_sha256=digest.hexdigest(),
                replies_sha256=sha256(encode(replies)).hexdigest(), scalar_steps=stats["steps"])


if __name__ == "__main__":
    print(json.dumps(study((HERE / "SEED").read_text().strip()), indent=2, sort_keys=True))
