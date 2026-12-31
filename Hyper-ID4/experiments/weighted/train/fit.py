import json
import math
import statistics
import sys

def check(ok):
    if not ok:
        raise ValueError("calibration")

def fit(x, y):
    m = len(x[0])
    mean = [statistics.mean(col) for col in zip(*x)]
    scale = [statistics.pstdev(col) or 1 for col in zip(*x)]
    z = [[1] + [(row[j]-mean[j])/scale[j] for j in range(1, m)] for row in x]
    a = [[math.fsum(row[i]*row[j] for row in z) + int(i == j and i > 0)
          for j in range(m)] + [math.fsum(row[i]*v for row, v in zip(z, y))] for i in range(m)]
    for i in range(m):
        check(a[i][i] > 0)
        a[i] = [v/a[i][i] for v in a[i]]
        for j in range(m):
            if j != i:
                a[j] = [b-a[j][i]*c for b, c in zip(a[j], a[i])]
    w = [r[-1]/s for r, s in zip(a, scale)]
    w[0] -= math.fsum(u*v for u, v in zip(w[1:], mean[1:]))
    return [round(v, 9) for v in w]

def train(data):
    modes = ["dispatch", "projection", "weighted"]
    check(data["modes"] == modes)
    x, y, seen = [], [[] for _ in range(6)], set()
    for i, t, row, times in data["rows"]:
        check((i,t) not in seen and len(row) == 20 and row[0] == 1 and len(times) == 3)
        check(all(type(q) in (int,float) and math.isfinite(q) for q in row))
        check(abs(row[1]-math.log1p(t)) < 1e-10)
        seen.add((i,t))
        x.append(row)
        for j, cells in enumerate(times):
            check(len(cells) == 3 and all(len(a) == 3 for a in cells))
            check(all(type(v) is int and v > 0 for a in cells for v in a))
            for warm in (0,1):
                samples = [v for a in cells for k,v in enumerate(a) if (k > 0) == warm]
                y[2*j+warm].append(math.log(statistics.median(samples)))
    check(seen == {(i,t) for i in range(36) for t in (16,96,512,4096,32768,131072)})
    return {"max": max(t for _,t in seen),
            **{k:[fit(x,y[2*i]),fit(x,y[2*i+1])] for i,k in enumerate(modes)}}

if __name__ == "__main__":
    with open(sys.argv[1],encoding="utf8") as f:
        result = train(json.load(f))
    print("const WeightedPrices=" + json.dumps(result,separators=(",",":")) + ";")
    print('if(typeof module!=="undefined")module.exports=WeightedPrices;')
