from collections import Counter
from decimal import Decimal
import json
from pathlib import Path
import re
from statistics import median
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "lab"))
from race import (archive, blocks, digest, draws, geo, groups, integer, methods,
                  refs, require, shared, trials, verify_recovery)

base = root / "evidence"
panels = ["shared", "all", *groups]


def table(labels, rows, last=False):
    print("|", " | ".join(labels), "|")
    print("|", " | ".join("---" for _ in labels), "|")
    for row in rows:
        require(len(row) == len(labels))
        print("|", " | ".join(map(str, row)), "|")
    if not last:
        print()


def ids(values):
    return ", ".join(map(str, sorted(values))) or "none"


def measure(doc):
    times, traces = {}, []
    require(len(doc["rows"]) == draws * len(groups))
    for i, row in enumerate(doc["rows"]):
        facts = row["facts"]
        require((facts["group"], facts["id"]) == (groups[i//draws], i%draws))
        require(set(row["results"]) == set(blocks))
        for j, block in enumerate(blocks):
            current = row["results"][block]
            require(set(current) == set(methods))
            med = times[4*i+j] = {}
            for method in methods:
                ns, trace = current[method]["ns"], current[method]["trace"]
                require(len(ns) == trials and all(integer(x) and x > 0 for x in ns))
                require(len(trace) == (trials if block == "steady" else 4))
                med[method] = median(list(map(Decimal, ns)))
                traces.append(trace)
    verify_recovery(doc, times)
    scores = {}
    for panel in panels:
        families = shared if panel == "shared" else groups if panel == "all" else [panel]
        for block in ["paid", *blocks]:
            kinds = blocks[:3] if block == "paid" else [block]
            sample = [k for k in times if groups[k//(4*draws)] in families and blocks[k%4] in kinds]
            require(len(sample) == len(kinds)*len(families)*draws)
            for ref in refs:
                ratios = {k: times[k][ref]/times[k]["concord"] for k in sample}
                ratio = geo(ratios.values())
                ties = [k for k, r in ratios.items() if r == 1]
                losses = [k for k, r in ratios.items() if r < 1]
                key = ".".join([panel, block, ref])
                value, tied, lost = doc["scores"][key]
                require(abs(Decimal(str(value))/ratio-1) < Decimal("1e-11"))
                require(tied == len(ties) and lost == losses)
                scores[key] = ratio, len(sample)-len(ties)-len(losses), losses, ties
    require(scores.keys() == doc["scores"].keys())
    return scores, traces


def load(name, seed):
    require(re.fullmatch("[0-9a-f]{32}", seed))
    runs, seen = [], set()
    for i in range(1, 4):
        doc = json.loads((base / f"{name}{i}.json").read_text())
        require(doc["seed"] == seed)
        scores, traces = measure(doc)
        identity = (doc["host"], traces, [r["facts"] for r in doc["rows"]])
        if not runs:
            first = identity
        require(identity == first)
        seen.add(digest(doc["rows"]))
        runs.append((doc, scores))
    require(len(seen) == len(runs))
    return runs


def recovery(runs):
    rows, details = [], []
    for i, (doc, _) in enumerate(runs, 1):
        for key, label in [("losses", "Original losses"), ("others", "Complement")]:
            panel = doc["recovery"][key]
            old, new = panel["invariant"], panel["concord"]
            require(len(panel["ids"]) == 24)
            converted = set(old["losses"]) & set(new["wins"])
            reversed_wins = set(old["wins"]) & set(new["losses"])
            for method, entry in [("Invariant", old), ("Concord", new)]:
                rows.append([i, label, method, f'{entry["ratio"]:.4f}', len(entry["wins"]),
                             len(entry["losses"]), len(entry["ties"]), ids(entry["losses"])])
            details.append([i, label, f'{len(converted)} of {len(old["losses"])}',
                            ids(converted), ids(reversed_wins)])
    print("## Historical recovery\n")
    print("The primary historical count is Concord’s strict wins on the 24 original losses in process one. "
          "Both methods use the same Phase rerun in each process. Selection on earlier losses can "
          "amplify apparent improvements. The complement contains the other 24 shared histories.\n")
    print("The original loss IDs are " + ids(runs[0][0]["recovery"]["losses"]["ids"]) + ".\n")
    table(["Run", "Cohort", "Method", "Phase / method", "Wins", "Losses", "Ties", "Loss IDs"], rows)
    print("A conversion requires an Invariant loss and a Concord win against Phase in the same process. "
          "The denominator counts Invariant losses in that rerun. Reversals require an Invariant win "
          "and a Concord loss. Both comparisons use strict inequalities.\n")
    table(["Run", "Cohort", "Converted", "Conversion IDs", "Reversal IDs"], details)


def breakdown(name, runs):
    print(f"## {name.title()} draw\n")
    print(f'Seed `{runs[0][0]["seed"]}`. Each score gives the geometric mean ratio followed by '
          'Concord wins, losses and ties in that order.\n')
    rows, outcomes, routes = [], [], []
    for i, (_, scores) in enumerate(runs, 1):
        for panel in panels:
            for block in ["paid", *blocks]:
                row = [i, panel, block]
                for ref in refs:
                    ratio, wins, lost, ties = scores[".".join([panel, block, ref])]
                    row.append(f"{ratio:.4f}× ({wins}/{len(lost)}/{len(ties)})")
                    if panel == "all" and block in ("paid", "steady"):
                        outcomes.append([i, block, ref.title(), ids(lost), ids(ties)])
                rows.append(row)
    table(["Run", "Panel", "Block", "Phase", "Invariant", "Native"], rows)
    print("### Loss and tie IDs across all five families\n")
    table(["Run", "Block", "Reference", "Loss IDs", "Tie IDs"], outcomes)
    print("### Concord routes\n")
    print("Each paid history contributes four routes from its repeated trace. Each steady session "
          "contributes six routes. All three processes agree on the traces.\n")
    for family in groups:
        for block, subset in [("paid", blocks[:3]), ("steady", blocks[3:])]:
            observed = Counter(letter for row in runs[0][0]["rows"] if row["facts"]["group"] == family
                               for k in subset for letter in row["results"][k]["concord"]["trace"])
            require(sum(observed.values()) == draws * (12 if block == "paid" else trials))
            routes.append([family, block, ", ".join(f"{k} {v}" for k, v in sorted(observed.items()))])
    table(["Family", "Block", "Route counts"], routes, last=name == "fresh")


def main():
    seed = (base / "SEED").read_text().strip()
    require(seed != archive["seed"])
    historical = load("historical", archive["seed"])
    fresh = load("fresh", seed)
    host = historical[0][0]["host"]
    require(host == fresh[0][0]["host"])
    print("# Concord scheduling results\n")
    print(f'{host["cpu"]}, CPU {host["affinity"]}, Node {host["node"]}, Linux {host["os"]}, '
          f'{host["cxx"]}, `OMP_NUM_THREADS={host["threads"]}`. The [protocol](../sdk/Timing.md) '
          'defines the two primary comparisons and the route codes.\n')
    print("Each ratio divides reference time by candidate time using six-round medians per history. "
          "Values above one favor the candidate. Paid includes plan creation, session setup and four "
          "queries per history. Steady measures single queries on a retained session. Shared covers "
          "pair, hidden, singular and linked. All adds memory. History IDs equal four times the "
          "zero-based graph index plus 0 for short, 1 for long, 2 for changed or 3 for steady.\n")
    print("Process one supplies each primary result. Processes two and three repeat the same inputs. "
          "Both draws use the same families. Related histories share program parameters.\n")
    rows = []
    for i, ((doc, _), (_, scores)) in enumerate(zip(historical, fresh), 1):
        recovered = doc["recovery"]["losses"]["concord"]
        ratio, wins, lost, ties = scores["shared.paid.phase"]
        rows.append([i, f'{len(recovered["wins"])}/24', f"{ratio:.4f}", f"{wins}/48", len(lost), len(ties)])
    table(["Run", "Historical wins", "Fresh Phase / Concord", "Fresh wins", "Fresh losses", "Fresh ties"], rows)
    recovery(historical)
    breakdown("historical", historical)
    breakdown("fresh", fresh)


if __name__ == "__main__":
    main()
