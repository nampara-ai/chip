from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from hashlib import sha256
from statistics import median
import json
import re
import sys

base = Path(__file__).resolve().parents[2] / "residue" / "lab"
if sha256((base / "review.py").read_bytes()).hexdigest() != "f0dd42e33540fa507c5971a5bc572945375ad9aabe0efc44c2699906122674e3":
    raise ValueError("reference hash mismatch")
sys.path.insert(0, str(base))
from review import blocks, digest, draws, geo, groups, integer, reconstruct, require, shared, trials

refs = ["phase", "residue", "native"]
methods = refs + ["invariant"]


def review(data, seed):
    require(set(data) == {"seed", "host", "rows", "scores"} and data["seed"] == seed)
    host = data["host"]
    require(set(host) == {"cpu", "node", "os", "cxx", "threads", "affinity"})
    require(all(isinstance(v, str) and v for v in host.values()))
    require(host["threads"] == "1" and re.fullmatch("[0-9]+", host["affinity"]))
    scores, traces, samples = defaultdict(list), [], 0
    routes = defaultdict(Counter)
    require(len(data["rows"]) == len(groups)*draws)
    for i, row in enumerate(data["rows"]):
        group, index = groups[i//draws], i % draws
        expected = dict(group=group, id=index, **reconstruct(seed, group, index))
        require(set(row) == {"facts", "results"} and digest(row["facts"]) == digest(expected))
        require(set(row["results"]) == set(blocks))
        for j, block in enumerate(blocks):
            measured = row["results"][block]
            require(set(measured) == set(methods))
            med = {}
            for method in methods:
                result = measured[method]
                require(set(result) == {"ns", "trace"})
                ns, trace = result["ns"], result["trace"]
                require(len(ns) == trials and all(integer(x) and x > 0 for x in ns))
                samples += len(ns)
                med[method] = median(list(map(Decimal, ns)))
                allowed = "N" if method == "native" else "NOAFMH" + {"phase": "X", "invariant": "TS"}.get(method, "")
                require(type(trace) is str and len(trace) == (trials if block == "steady" else 4))
                require(set(trace) <= set(allowed))
                traces.append(trace)
                routes[".".join([group, block, method])].update(trace)
            for panel in [group, "all"] + (["shared"] if group in shared else []):
                for bucket in [block] + ([] if block == "steady" else ["paid"]):
                    for ref in refs:
                        key = ".".join([panel, bucket, ref])
                        scores[key].append((i*len(blocks)+j, med[ref]/med["invariant"]))
    require(scores.keys() == data["scores"].keys())
    require(len(scores["shared.paid.phase"]) == 48 and len(scores["all.paid.phase"]) == 60)
    for key, pairs in scores.items():
        value, ties, losses = data["scores"][key]
        require(type(value) in (float, int) and integer(ties) and all(map(integer, losses)))
        require(ties == sum(r == 1 for _, r in pairs))
        require(losses == [i for i, r in pairs if r < 1])
        require(abs(Decimal(str(value))/geo([r for _, r in pairs])-1) < Decimal("1e-11"))
    return dict(samples=samples, scores=len(scores), routes=routes), (host, traces)


if __name__ == "__main__":
    seed, *paths = sys.argv[1:]
    require(len(paths) == 3 and re.fullmatch("[0-9a-f]{32}", seed))
    first, seen = None, set()
    for path in paths:
        data = json.loads(Path(path).read_text())
        result, identity = review(data, seed)
        if first is None:
            first = identity
        require(identity == first)
        key = digest(data["rows"])
        require(key not in seen)
        seen.add(key)
        print(json.dumps(result, separators=(",", ":")))
