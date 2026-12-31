import copy
import json
from statistics import median
from pathlib import Path

import paired


def reject(row, key, refs):
    try:
        paired.validate(row,key,refs)
    except AssertionError:
        return
    raise AssertionError(f"Accepted a damaged record for {key}")


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    root = Path(__file__).resolve().parent
    base = root/"baseline/Hyper-ID4"
    trial = root/"Hyper-ID4"
    saved = root/"results"
    refs = paired.controls(base,saved/"expected.json")
    data = saved/"comparison.jsonl"
    paired.verify(data,dict(zip(paired.BUILDS,(base,trial))),refs)
    meta, *records = map(json.loads,data.read_text().splitlines())
    for build, manifest in zip(paired.BUILDS,("base","final")):
        for line in (root/"diagnostic"/f"{manifest}-sha256.txt").read_text().splitlines():
            sha, name = line.split()
            rel = name.split("Hyper-ID4/",1)[1]
            if rel == "build/hyper_cpu":
                assert sha == meta["binary"][build]
            else:
                assert sha == meta["source"][build][rel]
    checked = 0
    for row,key in zip(records,paired.schedule(refs)):
        for field in ("pc", "flags", "registers", "ram", "cache_loaded", "l4_jit_cycles",
                      "compile_s", "eff_ghz", "l3_hits", "skipped_cycles", "args", "samples"):
            amended = copy.deepcopy(row)
            s = amended["samples"][-1]
            if field == "ram":
                s[field] = f'{int(s[field],16)^1:016x}'
            elif field == "cache_loaded":
                s[field] = True
            elif field == "skipped_cycles":
                s[field] = s["l2_cycle_jumped"] = 1
                s["l4_jit_cycles"] -= 1
            elif field == "args":
                amended["args"].remove("--no-skip")
            elif field == "samples":
                amended[field].pop()
            else:
                s[field] += 1
            reject(amended,key,refs)
            checked += 1
    print(f"PASS {checked} damaged records rejected")
    periods = json.loads((saved/"periods.json").read_text())
    audit = json.loads((saved/"audit.json").read_text())
    assert len(periods) == len(audit) == 8
    assert {p["name"] for p in periods} == set(audit) == set(list(refs)[:8])
    total = 0
    for p in periods:
        s = p["result"]
        name = p["name"]
        args, n, state = refs[name]
        assert p["command"] == [*args[:3],str(s["cycles"]),"--jit-only","--no-skip"]
        assert s["cycles"] == s["l4_jit_cycles"] and s["mode"] == "jit_native"
        assert s["scalar_cycles"] == s["spec_committed"] == 0
        assert not s["cache_loaded"] and all(s[k] == 0 for k in paired.SILENT)
        assert list(paired.state(s)) == p["expected"]
        total += s["cycles"]
        d = audit[name]
        assert d["cycles"] == n and d["expected"] == list(state)
        assert d["short_comparisons"] == 147968 and d["split_comparisons"] == 4608
        c = d["counts"]
        assert c["id4_dynamic_cycles"] + c["id4_plain"] + c["id4_region_cycles"] == n
        assert 0 < c["id4_dynamic_rounds"] <= c["id4_dynamic_cycles"]
    assert total == 1294637898156
    print(f"PASS {total:,} period-budget cycles and all eight counter audits")
    from benchmarks.lfsr import ROM, state
    fixed = json.loads((saved/"fixed.json").read_text())
    n = 50_000_000_000
    assert fixed["args"] == ["--hex",ROM.hex(),"--cycles",str(n),"--jit-only","--no-skip","--repeat","6"]
    assert fixed["expected"] == list(state(n))
    a,b = paired.BUILDS
    assert fixed["hashes"][a] == fixed["hashes"][b]
    warm = {a:[], b:[]}
    assert len(fixed["records"]) == 8
    for i,row in enumerate(fixed["records"]):
        build = (a,b,b,a)[i%4]
        assert row["sweep"] == 1+i//2 and row["build"] == build and len(row["samples"]) == 6
        for idx,s in enumerate(row["samples"]):
            assert s["cycles"] == s["l4_jit_cycles"] == n and s["mode"] == "jit_native"
            assert s["spec_committed"] == s["scalar_cycles"] == 0
            assert all(s[k] == 0 for k in paired.SILENT) and not s["cache_loaded"]
            assert s["run"] == idx+1 and (s["compile_s"]>0) == (idx==0)
            assert list(paired.state(s)) == fixed["expected"]
            assert s["wall_s"] > 0 and abs(s["eff_ghz"]-n/s["wall_s"]/1e9)<0.0001
            if idx:
                warm[build].append(n/s["wall_s"]/1e9)
    assert fixed["warm"] == {k:median(v) for k,v in warm.items()}
    print("PASS 48 long fixed-path controls, 2,400,000,000,000 cycles, identical code hashes")


if __name__ == "__main__":
    main()
