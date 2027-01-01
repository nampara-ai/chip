import json
import math
from decimal import Decimal, localcontext
from fractions import Fraction
from pathlib import Path
from statistics import median

def require(ok):
    if not ok:
        raise ValueError("invalid paired data")

def geo(xs):
    with localcontext() as c:
        c.prec = 60
        product = math.prod(xs)
        return float((Decimal(product.numerator) / product.denominator) ** (Decimal(1) / len(xs)))

def close(x, y):
    require(math.isclose(float(x), float(y), rel_tol=1e-13, abs_tol=0))

def pair(xs, a, b, n):
    require(len(xs) == n)
    require(all(type(t) is int and 0 < t < 2 ** 53 for row in xs for t in row))
    return median(Fraction(row[a], row[b]) for row in xs)

def ratios(race, scale, seed):
    require(seed == race["seed"] == scale["seed"])
    require(len(race["rows"]) == 37 and len(scale["rows"]) == 16)
    scores = {k: [] for k in ("process", "total", "repeat", "varied", "short", "watch")}
    for i, row in enumerate(race["rows"]):
        result = {"process": Fraction(*map(sum, row["loaded"]))}
        total = [[sum(side) for side in trial] for trial in row["cold"]]
        result["total"] = pair(total, 0, 1, 6)
        for k, times in row["raw"].items():
            result[k] = pair(times, 0, 1, 10)
            require([median(x) for x in zip(*times)] == row["summary"][k][:2])
            close(result[k], row["summary"][k][2])
        if i >= 5:
            for k in scores:
                scores[k].append(result[k])
    for k, xs in scores.items():
        s = race["summary"][k]
        require(len(xs) == 32)
        require(s["wins"] == sum(x > 1 for x in xs))
        require(s["losses"] == sum(x < 1 for x in xs))
        require(s["ties"] == xs.count(1))
        close(geo(xs), s["geomean"])
        for j in range(4):
            close(geo(xs[j::4]), s["strata"][j])
        omitted = [geo(xs[:i] + xs[i+1:]) for i in range(len(xs))]
        for f, j in [(min, 0), (max, 1)]:
            close(f(omitted), s["leaveOneOut"][j])
            close(f(xs), s["range"][j])
    for j, k in enumerate(["overHost", "overWindow"]):
        xs = []
        for row in scale["rows"]:
            x = pair(row["raw"], j, 2, 12)
            close(x, row[k])
            xs.append(x)
            require([median(col) for col in zip(*row["raw"])] == row["times"])
        s = scale["summary"][k]
        close(geo(xs), s["geomean"])
        close(min(xs), s["min"])
        close(max(xs), s["max"])
        require(sum(x > 1 for x in xs) == s["wins"])
    return {"primary": geo(scores["varied"]), "pairs": sum(len(xs) for row in race["rows"] for xs in row["raw"].values()),
            "triples": sum(len(row["raw"]) for row in scale["rows"])}

folder = Path(__file__).resolve().parent.parent / "evidence"
race, scale = (json.loads((folder / f"{k}.json").read_text()) for k in ("race","scale"))
seed = (folder / "SEED").read_text().strip()
result = ratios(race, scale, seed)
for obj, key in [(race["summary"]["varied"], "wins"), (scale["summary"]["overWindow"], "geomean"),
                 (scale["rows"][1], "overHost"), (race["summary"]["watch"]["strata"], 1)]:
    old = obj[key]
    obj[key] += 1
    try:
        ratios(race, scale, seed)
    except ValueError:
        pass
    else:
        raise RuntimeError("undetected alteration")
    obj[key] = old
print(json.dumps(result))
