from copy import deepcopy
import json

from benchmarks.compare import ROOT, verify


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    doc = json.loads((ROOT/"results"/"release-comparison.json").read_text())
    verify(doc)
    trials = 0
    for i in range(len(doc["runs"])):
        for change in ("flag", "state", "skip", "accounting", "time", "rate", "sample"):
            bad = deepcopy(doc)
            rec = bad["runs"][i]
            row = rec["samples"][-1]
            if change == "flag":
                rec["command"].remove("--no-skip")
            elif change == "state":
                row["flags"] ^= 1
            elif change == "skip":
                row["l2_cycle_jumped"] += 1
                row["skipped_cycles"] += 1
                row["l4_jit_cycles"] -= 1
            elif change == "accounting":
                row["l4_jit_cycles"] -= 1
            elif change == "time":
                rec["process_s"] = 0.0
            elif change == "rate":
                rec["cold_gcps"] *= 1.01
            else:
                rec["samples"].pop()
            try:
                verify(bad)
            except (AssertionError, RuntimeError):
                trials += 1
            else:
                raise AssertionError((i, change))
    print(f"PASS rejected {trials} altered records including a balanced one-cycle skip in each group")


if __name__ == "__main__":
    main()
