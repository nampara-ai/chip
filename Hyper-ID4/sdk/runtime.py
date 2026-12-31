import json
import os
import re
import subprocess
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from typing import NamedTuple

from .isa import _image


_ROOT = Path(__file__).resolve().parent.parent
_FLAGS = {
    "exact": ["--exact"],
    "strict": ["--no-skip"],
    "jit": ["--jit-only", "--no-skip"],
    "scalar": ["--baseline"],
    "verifier": ["--no-jit", "--no-skip"],
    "hyper": [],
}


class TraceStep(NamedTuple):
    cycle: int
    address: int
    instruction: int
    pc: int
    registers: int
    flags: int
    ram: int


def _cycles(n):
    if type(n) is not int or not 1 <= n < 1 << 64:
        raise ValueError("Cycles must be an integer in 1..2^64-1")
    return n


def _steps(rom, cycles):
    path = _ROOT / "reference" / "ID4-3G" / "verify" / "id4.py"
    spec = spec_from_file_location("_id4_reference", path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    cpu = module.CPU()
    for cycle in range(1, cycles + 1):
        address = cpu.pc
        byte = rom[address]
        yield TraceStep(cycle, address, byte, *cpu.step(byte))


def trace(image, cycles):
    return _steps(_image(image).ljust(256, b"\0"), _cycles(cycles))


def _check(row, cycles, mode, *, require_stream=False):
    def integer(key, limit=cycles):
        value = row.get(key)
        if type(value) is not int or not 0 <= value <= limit:
            raise RuntimeError(f"Invalid {key} in engine result")
        return value

    expected = {"scalar": "baseline", "jit": "jit_native", "exact": "exact_state"}.get(mode, "hyper_v3")
    if not isinstance(row, dict) or row.get("mode") != expected or integer("run") != 1:
        raise RuntimeError("Unexpected engine mode or run number")
    if integer("cycles") != cycles:
        raise RuntimeError("Engine returned a different cycle count")
    if not isinstance(row.get("ram"), str) or not re.fullmatch("[0-9a-fA-F]{16}", row["ram"]):
        raise RuntimeError("Invalid RAM image in engine result")
    state = integer("pc", 255), integer("registers", 65535), integer("flags", 15), int(row["ram"], 16)
    skipped = integer("skipped_cycles")
    jumps = sum(integer(k) for k in ("l2_affine_jumped", "l2_cycle_jumped", "l3_cycles_skipped"))
    if jumps != (0 if mode == "exact" else skipped):
        raise RuntimeError("Skip accounting mismatch")
    scalar = integer("scalar_cycles")
    jit = integer("l4_jit_cycles")
    spec = integer("spec_committed")
    if scalar + jit + spec + skipped != cycles:
        raise RuntimeError("Cycle accounting mismatch")
    if row.get("cache_loaded") is not False:
        raise RuntimeError("Unexpected disk cache")
    if mode != "hyper":
        silent = ("l2_cycle_certs", "l2_proof_cycles", "l2_affine_certs", "l3_hits",
                  "l3_probe_hits", "l3_slice_hits", "l3_compositions", "l3_max_k")
        if (skipped and mode != "exact") or any(integer(k) for k in silent):
            raise RuntimeError("Unexpected skip activity")
        if scalar and mode != "scalar":
            raise RuntimeError("Unexpected scalar tail")
    stream = ("l4_stream_bytes", "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history")
    history = 0
    if require_stream or any(k in row for k in stream):
        size, build_ns, probes, history = (integer(k, (1 << 64)-1) for k in stream)
        if not size and (build_ns or probes):
            raise RuntimeError("Stream activity without a published index")
        if mode != "exact" and (size or history):
            raise RuntimeError("Unexpected stream activity outside exact mode")
    exact = ("l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles")
    if mode != "exact" and (require_stream or any(k in row for k in exact)) and any(integer(k) for k in exact):
        raise RuntimeError("Unexpected exact counters outside exact mode")
    if mode == "exact":
        rounds = integer("l4_exact_rounds", skipped)
        edges = integer("l4_edge_rounds", rounds)
        cost = integer("l4_edge_cycles", skipped)
        if (history > rounds or edges > cost or rounds-edges > skipped-cost or bool(edges) != bool(cost)
                or bool(rounds-edges) != bool(skipped-cost)):
            raise RuntimeError("Invalid exact round accounting")
    if mode == "exact" and (spec or any(type(row.get(k)) not in (int, float) or row[k] != 0
                                        for k in ("eff_ghz", "speedup_vs_3ghz"))):
        raise RuntimeError("Unexpected throughput or speculation in exact mode")
    if {"jit": jit, "scalar": scalar, "verifier": spec}.get(mode, cycles) != cycles:
        raise RuntimeError("Unexpected execution path")
    return state


def run(image, cycles, *, mode="strict", verify=False, executable=None):
    image = _image(image)
    _cycles(cycles)
    if mode not in _FLAGS:
        raise ValueError(f"Unknown execution mode {mode!r}")
    path = _ROOT / "build" / "hyper_cpu" if executable is None else Path(executable).resolve()
    args = [str(path), "--hex", image.hex(), "--cycles", str(cycles), *_FLAGS[mode]]
    env = os.environ.copy()
    env.setdefault("OMP_NUM_THREADS", "1")
    try:
        proc = subprocess.run(args, env=env, capture_output=True, text=True)
    except FileNotFoundError as exc:
        raise RuntimeError(f"Missing engine {path}. Run make in {_ROOT}") from exc
    if proc.returncode:
        raise RuntimeError(f"Engine exited with status {proc.returncode}. {proc.stderr.strip()}")
    try:
        row = json.loads(proc.stdout)
    except ValueError as exc:
        raise RuntimeError("Expected one native JSON result") from exc
    actual = _check(row, cycles, mode, require_stream=True)
    if verify:
        for step in trace(image, cycles):
            pass
        if actual != step[3:]:
            raise RuntimeError(f"State mismatch at cycle {cycles}, expected {step[3:]}, got {actual}")
    return row
