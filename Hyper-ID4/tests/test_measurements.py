from copy import deepcopy
from contextlib import redirect_stdout
from io import StringIO
import json

from benchmarks.compare import ROOT, VERSION, source_hashes, verify


def reject(doc, change):
    try:
        verify(doc)
    except (AssertionError, RuntimeError):
        return
    raise AssertionError(change)


def check_candidate_metadata(archive):
    fixture = deepcopy(archive)
    fixture.update(candidate_version=VERSION, candidate_sha256=source_hashes(ROOT))
    for run in fixture["runs"]:
        if run["version"] == "v3.2":
            run["version"] = VERSION
            for row in run["samples"]:
                row.update(l4_exact_rounds=0, l4_edge_rounds=0, l4_edge_cycles=0, l4_stream_bytes=0,
                           l4_stream_build_ns=0, l4_stream_probes=0, l4_stream_history=0)
    with redirect_stdout(StringIO()):
        verify(fixture)
    for change in ("missing", "version", "hash", "subspace", "components", "group", "jit time", "rate", "speedup",
                   "l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles", "missing edges", "boolean",
                   "l4_stream_bytes", "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history",
                   "missing stream"):
        bad = deepcopy(fixture)
        row = bad["runs"][1]["samples"][0]
        if change == "missing":
            bad.pop("candidate_sha256")
        elif change == "version":
            bad["candidate_version"] = "v3.2"
        elif change == "hash":
            bad["candidate_sha256"]["src/hyper_cpu.c"] = "0" * 64
        elif change in ("subspace", "components"):
            bad["candidate_sha256"].pop(f"layer4/{change}.h")
        elif change.startswith("l4_"):
            row[change] = 1
        elif change == "missing edges":
            row.pop("l4_edge_cycles")
        elif change == "missing stream":
            row.pop("l4_stream_history")
        elif change == "boolean":
            row["l4_edge_rounds"] = False
        elif change == "group":
            bad["runs"][1]["version"] = "v3.2"
        elif change == "jit time":
            row["jit_s"] = row["wall_s"] + 1
        elif change == "rate":
            row["eff_ghz"] *= 1.01
        else:
            row["speedup_vs_3ghz"] *= 1.01
        reject(bad, change)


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
            reject(bad, (i, change))
            trials += 1
    print(f"PASS rejected {trials} altered records including a balanced one-cycle skip in each group")
    check_candidate_metadata(doc)
    print(f"PASS rejected nineteen alterations to the {VERSION} verification fixture")


if __name__ == "__main__":
    main()
