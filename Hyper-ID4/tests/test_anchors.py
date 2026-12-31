import sys
import json
from concurrent.futures import ThreadPoolExecutor
from tests.test_all import expect
from tests.fixtures import CUSTOM_PROGRAMS
from benchmarks.workloads import ROMS, STATES

from layer0.silicon_kernel import CHIP_DIR, certify_silicon_contract, run_analog_mna, calibrate_energy_macromodel

sys.path.insert(0, str(CHIP_DIR))
from verify.id4 import execute, cases


def check(pair):
    name, cycles = pair
    rom = ROMS[name]
    rows, end = run_analog_mna(rom, cycles)
    assert len(rows) == cycles and end["transistors"] == 2626
    for t, (r, step) in enumerate(zip(rows, execute(rom, cycles)), 1):
        got = r['pc'], r['registers'], r['flags'], int(r['ram'], 16)
        assert got == step == STATES[name](t), (name, t, got, step, STATES[name](t))
    expect(rom, cycles, got)
    expect(rom, cycles, got, "--jit-only")
    return dict(name=name, cycles=cycles, min_margin_V=min(r["margin_V"] for r in rows),
                peak_kcl_A=end["peak_kcl_A"], last_state=got)


def application(item):
    name, rom, n = item
    rows, _ = run_analog_mna(rom, n)
    ref = list(execute(rom, n))
    assert len(rows) == len(ref) == n
    for step, row in zip(ref, rows):
        assert step == (row["pc"], row["registers"], row["flags"], int(row["ram"], 16))
    expect(rom, n, ref[-1])
    expect(rom, n, ref[-1], "--jit-only")
    return dict(name=name, cycles=n, last_state=ref[-1])


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    print(json.dumps(certify_silicon_contract()), flush=True)
    with ThreadPoolExecutor(max_workers=4) as workers:
        for result in workers.map(check, [("counter12", 56), ("ram64", 89), ("lfsr32", 68), ("fib", 38),
                                          ("counter32", 89), ("mix32", 56)]):
            print(json.dumps(result), flush=True)
        fixtures = [(name, bytes.fromhex(h), n) for name, h, n in CUSTOM_PROGRAMS]
        for result in workers.map(application, fixtures):
            print(json.dumps(result), flush=True)
    for name, rom, n in cases():
        want = list(execute(rom, n))[-1]
        expect(rom, n, want)
        expect(rom, n, want, "--jit-only")
        print(name, "ID4-3G repository case passed", flush=True)
    for name, rom in ROMS.items():
        for i, state in enumerate(execute(rom, 60000), 1):
            assert state == STATES[name](i), (name, i, state, STATES[name](i))
        print(name, "60000 consecutive ID4-3G ISA checks passed", flush=True)
    print("Measured energy per opcode", json.dumps(calibrate_energy_macromodel()), flush=True)


if __name__ == "__main__":
    main()
