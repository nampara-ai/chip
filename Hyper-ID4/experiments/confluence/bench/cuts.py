from pathlib import Path
import sys

base = Path(__file__).resolve().parents[2] / "quotient" / "bench"
sys.path.insert(0, str(base))
from inputs import Windows, cases, encode, image, require, source


def path(model):
    indexed = {}
    for i, n in enumerate(model.marks):
        point = model.state_at(n)
        require(tuple(point["ram"][digit] for digit in model.cells) == model.seeds[i])
        code = encode(point)
        if code in indexed:
            require(i == len(model.marks) - 1)
            return indexed
        indexed[code] = i
    raise ValueError("no full state repeat")


def charge(model, i):
    rounds, clocks, *counts = model.totals[i]
    return dict(rounds=str(rounds), clocks=str(clocks), counts=list(map(str, counts)))


def audit(case, seed):
    group, idx = case["id"].split(".")
    board, starts, rows = image(seed, group, int(idx))
    require(case["board"] == board)
    q = case["queries"]
    states = [q[j]["state"] for j in [0, 5, 6]]
    require(states[::2] == starts)
    x, y, z = [Windows(board, s, rows) for s in states]
    if x.public:
        return dict(join=None, donorIndex=None, needed=1, lengths=[1, 1, 1])
    a, b, c = [path(m) for m in (x, y, z)]
    lengths = list(map(len, [a, b, c]))
    require(lengths == case["epochs"])
    join = None
    for k, j in b.items():
        if k in a:
            i = a[k]
            join = dict(source=charge(y, j), donor=charge(x, i), state=y.state_at(y.marks[j]))
            require(join["state"] == x.state_at(x.marks[i]))
            require(join["source"] != join["donor"])
            break
    return dict(join=join, donorIndex=None if join is None else i,
                needed=len(b) if join is None else j, lengths=lengths)


def panel():
    seed = (source / "SEED").read_text().strip()
    sets = cases()
    return dict(sets=sets, cuts={case["id"]: audit(case, seed) for case in sets})


if __name__ == "__main__":
    print(encode(panel()).decode())
