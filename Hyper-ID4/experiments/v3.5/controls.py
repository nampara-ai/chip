from copy import deepcopy
from functools import lru_cache
from pathlib import Path
import sys

import analyze
from queries import BATCH, STATES, require, word_oracle


def challenge(data, name, change, expected):
    altered = deepcopy(data)
    change(altered)
    try:
        analyze.replay(altered, False)
    except (ValueError, RuntimeError) as exc:
        require(expected in str(exc), (name, str(exc), expected))
        print("detected", name, str(exc))
        return
    raise AssertionError(name)


def main(path):
    data = analyze.load(path)
    original = analyze.checks
    memorized = lru_cache(None)(lambda key, ns:original(key, list(ns)))
    analyze.checks = lambda key, ns:memorized(key, tuple(ns))
    analyze.replay(data, False)
    cases = [
        ("native", 1, dict(elapsed=0), "timer"),
        ("native", 4, dict(entry=-1), "affinity"),
        ("native", 5, dict(n=1), "native endpoint"),
        ("native", 6, dict(state="00"*16), "native endpoint"),
        ("native", 7, dict(calls=2), "calls"),
        ("native", 8, dict(run=20), "order"),
        ("native", 9, dict(outer_stop=0), "outer"),
        ("exact", 0, dict(cap=0), "query order"),
        ("exact", 1, dict(actual="0"*64), "query endpoint"),
        ("exact", 2, dict(calls=BATCH-1), "calls"),
        ("exact", 3, dict(budgets_sha=""), "query inputs or debit"),
        ("exact", 4, dict(debit_sha=""), "query inputs or debit"),
        ("exact", 5, dict(rounds_sha=""), "query inputs or debit"),
        ("exact", 6, dict(kind="query"), "query order"),
        ("modules", 1, dict(hex="00"), "module identity"),
        ("modules", 2, dict(label="3.3"), "module identity"),
        ("cold", 2, dict(process_ns=-1), "cold time"),
    ]
    for category,i,patch,expected in cases:
        challenge(data, category+" "+next(iter(patch)), lambda d:d[category][i].update(patch), expected)
    if data["host"].get("bracket"):
        challenge(data, "outside timer", lambda d:d["native"][0].update(high=1), "timer containment")
    challenge(data, "balanced skip", lambda d:d["modules"][0]["cli"].update(skipped_cycles=1,
              l4_jit_cycles=d["modules"][0]["cli"]["cycles"]-1, l2_cycle_jumped=1), "Unexpected skip")
    challenge(data, "altered audit", lambda d:d["modules"][2]["audit"]["counts"].update(exact_rounds=1), "exact coverage")
    challenge(data, "false native round count", lambda d:d["modules"][1]["audit"]["counts"].update(rounds=3), "fixed rounds")
    challenge(data, "lost row", lambda d:d["native"].pop(), "shorter")
    challenge(data, "duplicate", lambda d:d["native"].insert(1,d["native"][0]), "chronology")
    challenge(data, "wrong reference", lambda d:d["scalar"][0]["result"].update(flags=8), "reference")
    src = Path(__file__).with_name("queries.py").read_text()
    old = "15*(depth*cost-(depth == w))"
    require(src.count(old) == 1, "wrap control")
    ns = {"__name__":"control"}
    exec(compile(src.replace(old,"15*depth*cost"), "wrong-ring-cost", "exec"), ns)
    n = 10**12
    expected = STATES["counter32"](n)
    wrong = ns["word_oracle"]("counter32", n)[0]
    require(wrong != expected == word_oracle("counter32", n)[0], "missed ring fault")
    print("detected previous word oracle fault after wraps", wrong, "expected", expected)
    print("PASS", len(cases)+7+int(bool(data["host"].get("bracket"))), "deliberate faults")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
