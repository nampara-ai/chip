import json
import sys
from collections import Counter, defaultdict
from decimal import Decimal, getcontext
from statistics import median

getcontext().prec = 60


def require(test):
    if not test:
        raise ValueError("timing evidence mismatch")


def inspect(path):
    with open(path, encoding="utf8") as f:
        data = json.load(f)
    require(data["host"]["affinity"].isdigit())
    ids = ["feedback" + str(i) for i in range(16)]
    ids += ["decline" + str(i) for i in range(16, 20)]
    ids += [name + str(n) for name in ["factory", "grid"] for n in [1, 4, 16]]
    require([x["facts"]["id"] for x in data["rows"]] == ids)
    metrics = defaultdict(list)
    routes = defaultdict(Counter)
    trials = Counter()
    declined = Counter()
    samples = 0
    for row in data["rows"]:
        facts = row["facts"]
        group = facts["group"]
        require(group in {"feedback", "decline", "factory", "grid"})
        require(facts["id"].startswith(group))
        cohort = group if group in {"feedback", "decline"} else "apps"
        sizes = dict(warm=7, first=3, series=5)
        if cohort != "apps":
            sizes["reuse"] = 5
            t = facts["warm"]["dt"] + (61440 if group == "decline" else 0)
            require(facts["reuse"]["deadlines"] == [t, t - 1, t + 1, t - 2, t + 2])
        if group == "feedback":
            sizes["long"] = 7
        require(row["samples"].keys() == sizes.keys() == row["policy"].keys())
        for key, n in sizes.items():
            expected = {"native", "orbit", "hierarchy", "auto"}
            if key in ("series", "reuse"):
                expected.add("adaptive")
            else:
                expected.add("product")
            if key == "warm":
                expected.add("calendar")
            if key in {"warm", "long"}:
                expected.add("cppEvent")
                if cohort != "apps":
                    expected.add("cppOrbit")
                detail = facts[key]
                require(detail["nativeSkipped"] == 0)
                for k in ("orbitSkipped", "hierarchySkipped", "productRepresented"):
                    require(0 <= detail[k] <= detail["dt"])
            table = row["samples"][key]
            require(table.keys() == expected)
            times = {}
            for name, seq in table.items():
                require(len(seq) == (9 if name.startswith("cpp") else n))
                require(all(type(t) is int and t > 0 for t in seq))
                times[name] = Decimal(median(seq))
                samples += len(seq)
            policy = row["policy"][key]
            require(len(policy) == n)
            for j, run in enumerate(policy):
                require(len(run["routes"]) == (5 if key in ("series", "reuse") else 1))
                require(set(run["routes"]) <= {"native", "orbit", "hierarchy", "mosaic"})
                if key in ("series", "reuse"):
                    require(run["requests"] == 5 and 0 <= run["declined"] <= run["trials"])
                    spent = [run[k] for k in ("buildNs", "orbitBuildNs", "failedNs")]
                    require(min(spent) >= 0 and sum(spent) <= table["auto"][j])
                    require(0 <= run["orbitReuses"] <= run["routes"].count("orbit"))
                    bucket = cohort + "/" + key
                    routes[bucket].update(run["routes"])
                    trials[bucket] += run["trials"]
                    declined[bucket] += run["declined"]

            def record(name, baseline, solver="auto"):
                metrics[(cohort if key != "long" else "long") + name].append(baseline / times[solver])

            oracle = min(times[k] for k in ("native", "orbit", "hierarchy"))
            if key == "first":
                record("First", times["product"])
                record("FirstOracle", oracle)
            elif key in ("series", "reuse"):
                label = key.title()
                record(label, times["adaptive"])
                record(label + "Native", times["native"])
                record(label + "Oracle", oracle)
            else:
                host = min(value for name, value in times.items() if name.startswith("cpp"))
                record("Hierarchy", times["product"], "hierarchy")
                if key == "warm":
                    record("Native", times["calendar"], "native")
                    record("HostNative", times["cppEvent"], "native")
                    record("Orbit", host, "orbit")
                    record("AutoHost", host)
                    record("AutoProduct", times["product"])
                    record("AutoOracle", oracle)
                else:
                    record("Host", host)
                    record("Product", times["product"])
                    record("Oracle", oracle)
    require(metrics.keys() == data["summary"].keys())
    for key, values in metrics.items():
        summary = data["summary"][key]
        require(summary["n"] == len(values))
        require(summary["wins"] == sum(v > 1 for v in values))
        require(summary["ties"] == sum(v == 1 for v in values))
        product = Decimal(1)
        for v in values:
            product *= v
        geo = product ** (Decimal(1) / len(values))
        for metric, value in [("min", min(values)), ("max", max(values)), ("geo", geo)]:
            require(abs(Decimal(str(summary[metric])) / value - 1) <= Decimal("6e-10"))
    print(json.dumps(dict(groups=len(metrics), samples=samples, seriesRoutes=routes,
                          seriesTrials=trials, seriesDeclines=declined)))


if __name__ == "__main__":
    inspect(sys.argv[1])
