import ctypes as c
import json
import os
import re
from pathlib import Path
from random import Random
import shutil
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

from benchmarks.bench_realtime import EXE, check_accounting, state
from benchmarks.workloads import ROOT, lfsr

sys.path.insert(0, str(ROOT / "reference" / "ID4-3G"))
from verify.id4 import CPU


class State(c.Structure):
    _fields_ = [("ram", c.c_uint64), ("regs", c.c_uint16), ("pc", c.c_uint8), ("flags", c.c_uint8)]


class Module:
    def __init__(self, path, instrumented):
        self.lib = c.CDLL(str(path))
        self.fn = self.lib.id4_jit_exec
        self.fn.restype = None
        self.fn.argtypes = [c.POINTER(State), c.c_uint64]
        self.counters = [c.c_uint64.in_dll(self.lib, k) for k in
                         ("id4_rounds", "id4_region_cycles", "id4_plain")] if instrumented else []

    def step(self, start, n):
        pc, regs, flags, ram = start
        s = State(ram, regs, pc, flags)
        for counter in self.counters:
            counter.value = 0
        self.fn(c.byref(s), n)
        counts = tuple(v.value for v in self.counters)
        if counts:
            assert counts[0]*59 == counts[1] and counts[1]+counts[2] == n, (counts, n)
        return (s.pc, s.regs, s.flags, s.ram), counts


def capture(dest, rom):
    dest.mkdir()
    gcc = shutil.which("gcc")
    assert gcc
    wrapper = dest / "gcc"
    wrapper.write_text("""#!/bin/sh
set -eu
"$COMPILER" "$@"
for arg in "$@"
do
    case "$arg" in
        */rom.c) cp "$arg" "$OUTPUT/emitted.c" ;;
        */rom.so) cp "$arg" "$OUTPUT/native.so" ;;
    esac
done
""")
    wrapper.chmod(0o700)
    env = dict(os.environ, COMPILER=gcc, OUTPUT=str(dest), PATH=str(dest)+os.pathsep+os.environ["PATH"])
    sp.run([str(EXE), "--jit-only", "--hex", rom.hex(), "--cycles", "4097"],
           env=env, check=True, stdout=sp.DEVNULL)
    sp.run([gcc, "-DID4_AUDIT", "-O3", "-march=native", "-shared", "-fPIC", "emitted.c",
            "-o", "counted.so"], cwd=dest, check=True)
    return Module(dest / "native.so", False), Module(dest / "counted.so", True)


def cpu_from(st):
    pc, regs, flags, ram = st
    cpu = CPU()
    cpu.pc = pc
    cpu.flags = flags
    cpu.r = [(regs >> (4*i)) & 15 for i in range(4)]
    cpu.ram = [(ram >> (4*i)) & 15 for i in range(16)]
    return cpu


def check_cuts(rom, modules, rng):
    tested = guarded = 0
    fixed = rom[0] % 16 * 16 + rom[2] % 16 * 256 + rom[4] % 16 * 4096
    for j in range(96):
        regs = fixed | (j % 16)
        if j >= 48:
            regs ^= 1 << (4 + j % 12)
        start = (9, regs, j % 16, rng.getrandbits(64))
        cpu = cpu_from(start)
        for n in range(1, 2*59+1):
            want = cpu.step(rom[cpu.pc])
            for mod in modules:
                got, counts = mod.step(start, n)
                assert got == want, (start, n, got, want)
                if counts:
                    assert counts[0] == (n//59 if j < 48 else 0), (n, j, counts)
                    guarded += int(counts[0] > 0)
                tested += 1
    return tested, guarded


def check_timed_path(modules, mode, n):
    p = sp.run([str(EXE), "--rom", str(ROOT/"roms/lfsr32.rom"), "--cycles", str(n), *mode],
               check=True, capture_output=True, text=True, env=dict(os.environ, OMP_NUM_THREADS="1"))
    row = json.loads(p.stdout)
    check_accounting(row)
    before = row["spec_committed"]
    assert row["skipped_cycles"] == 0 and row["l4_jit_cycles"] == n - before
    assert state(row) == lfsr.state(n)
    aligned = 9 + max(0, (before-9+58)//59)*59
    rounds, tail = divmod(n-aligned, 59)
    prefix = aligned-before
    for mod in modules:
        got, counts = mod.step(lfsr.state(before), n-before)
        assert got == state(row)
        if counts:
            assert counts == (rounds, 59*rounds, prefix+tail), counts
            print(f"PASS {mode[0]}    cycles={n} verifier={before} plain={counts[2]} "
                  f"rounds={counts[0]} region_cycles={counts[1]} skipped=0 state={got}", flush=True)


def check_long_stops(modules):
    n = 5_000_000_000
    orbit = lfsr.ENTRY + lfsr.PERIOD * lfsr.COST
    start = (0, 0, 0, 0)
    for total in (*range(n, n+lfsr.COST), orbit-1, orbit+1):
        got, _ = modules[0].step(start, total)
        assert got == lfsr.state(total), (total, got)
        resumed, _ = modules[0].step(got, 2*lfsr.COST+1)
        assert resumed == lfsr.state(total + 2*lfsr.COST+1)
    got, counts = modules[1].step(start, orbit+1)
    assert counts == (lfsr.PERIOD, orbit-lfsr.ENTRY, lfsr.ENTRY+1)
    assert got == lfsr.state(orbit+1)
    print(f"PASS all {lfsr.COST} tail positions from {n:,} cycles and both sides of the period, including resumes")
    print(f"PASS instrumented full period plus one cycle, rounds={counts[0]} region_cycles={counts[1]} plain={counts[2]}")


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    out = ROOT/"build"/"codegen"
    out.mkdir(exist_ok=True)
    rng = Random(0x1d432)
    with TemporaryDirectory() as tmp:
        base = Path(tmp)
        rom = (ROOT/"roms/lfsr32.rom").read_bytes()
        assert rom == lfsr.ROM
        live = capture(base/"lfsr", rom)
        shutil.copyfile(base/"lfsr"/"emitted.c", out/"emitted.c")
        for lib in ("native", "counted"):
            dump = sp.check_output(["objdump", "-d", "--no-show-raw-insn", "-Mintel",
                                    "--disassemble=region_9", lib+".so"], text=True, cwd=base/"lfsr")
            assert "<region_9>" in dump
            (out/(lib+".asm")).write_text(re.sub(r"[ \t]+# [^\n]*", "", dump))
        for opt in (["--jit-only", "--no-skip"], ["--no-skip"]):
            check_timed_path(live, opt, 5_000_000_000)
        check_long_stops(live)
        total, active = check_cuts(rom, live, rng)
        for i in range(7):
            altered = bytearray(rom)
            for pos in (0, 2, 4):
                altered[pos] = 0x90 | rng.randrange(16)
            order = rng.sample(range(16), 8)
            if i == 0:
                order = list(range(8))
            if i == 1:
                order = [0, 3, 7, 2, 15, 13, 0, 13]
            for pos, ins in enumerate(altered):
                if 0xb0 <= ins < 0xd0:
                    altered[pos] = (ins & 240) | order[ins & 15]
            if i >= 2:
                altered[13 + (i-2)*8] = 0xd4
            modules = capture(base/str(i), altered)
            count, fast = check_cuts(altered, modules, rng)
            total += count
            active += fast
        print(f"PASS {total} native and instrumented state comparisons at every stop over two rounds, "
              f"{active} instrumented calls entered a region, 8 ROMs")
        print("PASS guard hits and misses, changed constants, branches, RAM permutations and aliases")


if __name__ == "__main__":
    main()
