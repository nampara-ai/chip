import json
from collections import Counter
from math import exp, log
from pathlib import Path
from statistics import median

base = Path(__file__).resolve().parent.parent / "evidence"
seed = (base / "SEED").read_text().strip()


def read(name):
    return json.loads((base / (name + ".json")).read_text())


def require(x):
    if not x:
        raise ValueError("invalid panel")


def table(labels, rows):
    print("|", " | ".join(labels), "|")
    print("|", " | ".join("---" for _ in labels), "|")
    for row in rows:
        require(len(row) == len(labels))
        print("|", " | ".join(map(str, row)), "|")
    if labels[0:2] != ["Process", "Family"]:
        print()


def ms(t):
    return f"{t / 1e6:.4f}"


def numbered(name):
    for i in range(1, 4):
        v = read(name + str(i))
        require(v["seed"] == seed)
        yield i, v


def geo(ratios):
    return exp(sum(map(log, ratios)) / len(ratios))


panels = {"observers": 18, "clocks": 20, "long": 8, "historical": 18}
durations = [10**18, 10**18+1, 10**18+173, 10**18+43211, 10**24+91, 2**3072+331, 200003]
large, retained, direct, losses = [], [], [], []
first = None
for i, doc in numbered("speed"):
    require(doc["times"] == list(map(str, durations)))
    groups = doc["groups"]
    require(list(groups) == list(panels))
    facts = []
    for name, size in panels.items():
        require(len(groups[name]) == size)
        for j, r in enumerate(groups[name]):
            require(j == r["id"] and len(r["routes"]) == len(r["ns"]) == 7)
            require(set(r["routes"]) <= {"feedback", "trajectory"})
            require(all(type(t) is int and t > 0 for t in [*r["ns"], r["native"], r["setup"]]))
            require(r["paid"] == r["setup"] + r["ns"][0])
            facts.append([r["input"], r["digest"], r["routes"]])
    require(len({item[0] for item in facts}) == 64)
    if first is None:
        first = facts
        host = doc["host"]
    require(facts == first and host == doc["host"])
    fresh = sum([v for k, v in groups.items() if k != "historical"], [])
    for name, cases in [("fresh", fresh), *groups.items()]:
        paid = [r["paid"] for r in cases]
        routes = Counter(r["routes"][0] for r in cases)
        large.append([i, name, len(cases), routes["feedback"], routes["trajectory"],
                      ms(median(r["setup"] for r in cases)), ms(median(paid)), ms(max(paid)),
                      sum(t >= 10**9 for t in paid)])
        retained.append([i, name, *[ms(median(r["ns"][j] for r in cases)) for j in range(1, 6)],
                         ms(max(r["ns"][5] for r in cases))])
        ratios = [r["native"] / r["ns"][-1] for r in cases]
        direct.append([i, name, ms(median(r["native"] for r in cases)),
                       ms(median(r["ns"][-1] for r in cases)), f"{geo(ratios):.3f}",
                       sum(x < 1 for x in ratios), sum(x == 1 for x in ratios)])
        if name != "fresh":
            for r in cases:
                if r["paid"] >= 10**9:
                    losses.append([i, name, r["id"], ms(r["paid"])])


print("# Measured time to exact state\n")
print(f'The key is `{seed}`. The host reports {host["cpu"]}, Node {host["node"]}, '
      f'CPU {host["affinity"]}, OMP_NUM_THREADS={host["threads"]}. '
      'All latency columns are milliseconds. Every row uses raw timings. '
      'See the [protocol](../Protocol.md) for boundaries and checks.\n')
print("## First query at one quintillion ticks\n")
print("Process one is primary. The 46 fresh draws comprise observers, clocks and long. "
      "Historical uses the original 18 transfer inputs. Each program has a new plan and session. "
      "Setup includes compilation and session creation. Paid includes setup and the first call. "
      "Route counts refer to that call.\n")
table(["Process", "Panel", "Programs", "Feedback", "Trajectory", "Median setup", "Median paid",
       "Max paid", "At least 1 s"], large)
if losses:
    table(["Process", "Panel", "Graph", "Paid"], losses)
print("## Retained session\n")
print("Medians across the same graphs after the initial answer. The first three columns use "
      "offsets from one quintillion. The final two summarize a 3073-bit deadline.\n")
table(["Process", "Panel", "+1", "+173", "+43211", "10²⁴ + 91", "2³⁰⁷² + 331", "Last maximum"], retained)
print("## Bounded diagnostic at 200003 ticks\n")
print("Each native call follows the last query on the same declaration. Both use the same original input. "
      "The automatic session retains its laws. The native worker reports zero skipped ticks. "
      "The ratio is the geometric mean of native time divided by retained query time. "
      "Losses count slower automatic calls. This fixed-order diagnostic has no compilation charge.\n")
table(["Process", "Panel", "Median native", "Median retained", "Ratio", "Losses", "Ties"], direct)

print("## Four-method scheduler study\n")
print("Each ratio is the geometric mean of reference time divided by Invariant time. Above one favors "
      "Invariant. Paid includes the short, long and changed histories with fresh plans. Each entry "
      "also gives Invariant losses and ties. Shared includes pair, hidden, singular and linked, "
      "with memory added for all. The [timing protocol](../sdk/Selection.md) defines the blocks.\n")
scores, decisions, indices = [], [], []
for i, doc in numbered("selection"):
    require(all(doc["host"][k] == v for k, v in host.items()))
    for group in ["shared", "all", "pair", "hidden", "singular", "linked", "memory"]:
        for block in ["paid", "short", "long", "changed", "steady"]:
            cells = []
            for reference in ("phase", "residue", "native"):
                ratio, ties, lost = doc["scores"][".".join((group, block, reference))]
                cells.append(f"{ratio:.4f} / {len(lost)} / {ties}")
                if reference == "phase" and group == "all" and block == "paid":
                    indices.append([i, ", ".join(map(str, lost)) or "none"])
            scores.append([i, group, block, *cells])
    for group in ["pair", "hidden", "singular", "linked", "memory"]:
        letters = Counter(letter for row in doc["rows"] if row["facts"]["group"] == group
                          for k, blk in row["results"].items() if k != "steady"
                          for letter in blk["invariant"]["trace"])
        require(sum(letters.values()) == 48)
        decisions.append([i, group, *[letters[k] for k in "TSFONAMH"]])
table(["Process", "Panel", "Block", "Phase / losses / ties", "Residue / losses / ties",
       "Native / losses / ties"], scores)
print("The file index equals four times the zero-based graph index plus zero for short, "
      "one for long or two for changed. See each ledger for losses against all references.\n")
table(["Process", "All paid losses against Phase"], indices)
print("## Automatic choices\n")
print("Each paid history contributes one four-letter trace per graph, checked across all six rounds.\n")
table(["Process", "Family", "Trajectory", "Sparse", "Feedback", "Orbit", "Native", "Anchor",
       "Mosaic", "Hierarchy"], decisions)
