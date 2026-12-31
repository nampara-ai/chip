import json
import os
import subprocess
import tempfile
from pathlib import Path

CHIP_DIR = Path(os.environ.get("ID4_DIR", Path(__file__).resolve().parents[1] / "reference" / "ID4-3G")).resolve()
CPU_MNA = CHIP_DIR / "build" / "cpu_mna"


def certify_silicon_contract():
    res = subprocess.run(
        ["python3", "-B", "-m", "tests.switch_id4"],
        cwd=str(CHIP_DIR),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout.strip().splitlines()[-1])


def run_analog_mna(rom_bytes: bytes, cycles: int, matched: bool = True):
    mode = "--matched" if matched else "--nominal"
    with tempfile.TemporaryDirectory() as tmp:
        rom_path = Path(tmp) / "prog.rom"
        rom_path.write_bytes(rom_bytes)
        res = subprocess.run(
            [str(CPU_MNA), "--rom", str(rom_path), "--cycles", str(cycles), mode, "--summary-only"],
            capture_output=True,
            text=True,
            check=True,
        )
    lines = [json.loads(line) for line in res.stderr.splitlines() if line.strip()]
    cycle_records = lines[:-1]
    summary = lines[-1]
    assert summary["ok"] == 1
    assert summary["peak_kcl_A"] <= 5e-13
    return cycle_records, summary


def anchor_check(rom_bytes: bytes, cycles: int, expected_state: dict):
    records, summary = run_analog_mna(rom_bytes, cycles)
    last = records[-1]
    got = {
        "pc": last["pc"],
        "registers": last["registers"],
        "flags": last["flags"],
        "ram": int(last["ram"], 16),
    }
    match = (got == expected_state)
    return {
        "match": match,
        "analog_state": got,
        "expected_state": expected_state,
        "margin_V": last["margin_V"],
        "peak_kcl_A": summary["peak_kcl_A"],
        "mean_vdd_fJ": summary["mean_vdd_fJ"],
        "total_vdd_fJ": sum(r["vdd_fJ"] for r in records),
        "total_heat_fJ": sum(r["heat_fJ"] for r in records),
    }


def calibrate_energy_macromodel():
    cal_rom = bytes.fromhex(
        "00 97 A4 93 11 21 31 41 51 60 70 80 C0 B0 D1 E1 F0"
    )
    records, _ = run_analog_mna(cal_rom, len(cal_rom))
    by_op = {}
    for rec in records:
        op = rec["instruction"] >> 4
        by_op.setdefault(op, []).append((rec["vdd_fJ"], rec["heat_fJ"]))
    model = {}
    for op in range(16):
        samples = by_op[op]
        model[op] = {
            "vdd_fJ": sum(x[0] for x in samples) / len(samples),
            "heat_fJ": sum(x[1] for x in samples) / len(samples),
        }
    return model


if __name__ == "__main__":
    cert = certify_silicon_contract()
    print("Layer 0 BDD Contract:", json.dumps(cert))
    model = calibrate_energy_macromodel()
    print(f"Calibrated 16-opcode analog energy macromodel (ADD={model[1]['vdd_fJ']:.1f} fJ, ST={model[12]['vdd_fJ']:.1f} fJ)")
