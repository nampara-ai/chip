import argparse
import ctypes as c
import hashlib
import importlib.util
import json
from pathlib import Path
import random
import subprocess
import tempfile

from kernel import Blocks, U, V, I, PU, split

HERE = Path(__file__).resolve().parent
INPUT = "75a436cdf4c14c88c85dbda50bfc772b68a4c7128ae4bfdfc5d2c5f422679889"
INTERPRETER = "6898d7b43029598fd5c2f8d2c3483162039bdd002494512b3e3b7871ebb23603"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode()


def build(folder):
    dest = Path(folder) / "walk.so"
    subprocess.run(["cc", "-O3", "-std=c17", "-Wall", "-Wextra", "-Werror",
                    "-shared", "-fPIC", HERE / "walk.c", "-lgmp", "-o", dest], check=True)
    dll = c.CDLL(str(dest))
    dll.walk.argtypes = [U, U, U, U, I, U, c.POINTER(I), U, c.POINTER(V), c.POINTER(V), PU]
    dll.walk.restype = U
    dll.mul32.argtypes = [PU, U, PU, U, PU]
    dll.mul32.restype = None
    return dll


def model(r):
    width, mask = r["width"], r["feedback_mask"]
    assert 0 < width <= 32 and 0 < mask < (1 << width)
    assert 0 < r["initial"] < (1 << width)
    jump = {"paired": 2, "serial": 1}[r["family"].split("_")[0]]
    a = [(mask >> (jump - 1 - i)) if i < jump else (1 << (i - jump)) for i in range(width)]
    return a, jump


def observe(a, mask):
    return sum(((mask & v).bit_count() & 1) << j for j, v in enumerate(a))


def price_form(r, a):
    lag = any(kind == "lag" for kind, _, _, _ in r["probes"])
    base = 2 * r["price_base"]
    prelude = r["price_base"] if lag else None
    terms = []
    for kind, lanes, f, d in r["probes"]:
        assert kind in ("bit", "parity", "lag", "zero")
        masks = [sum(1 << (4*j + i) for j in lanes) for i in range(4) if f >> i & 1]
        if lag:
            selected = sum((m & r["initial"]).bit_count() & 1 for m in masks)
            prelude += d * (selected == 0 if kind == "zero" else bool(selected))
        if kind == "zero":
            assert len(masks) == 2 and len(lanes) == 1
            left, right = [observe(a, m) if lag else m for m in masks]
            base += 2*d
            terms.extend((m, -d) for m in (left, right, left ^ right))
        else:
            assert len(masks) == 1
            m = masks[0]
            if lag:
                m = observe(a, m) ^ (m if kind == "lag" else 0)
            terms.append((m, 2*d))
    assert r["price_base"] + sum(min(d, 0) for _, _, _, d in r["probes"]) > 0
    return prelude, base, terms


def scalar(dll, r, jump, indices):
    probes = []
    for kind, lanes, field, d in r["probes"]:
        m = sum(field << (4*j) for j in lanes)
        assert m < (1 << 31)
        tag = 1 if kind == "lag" else 2 if kind == "zero" else 0
        probes.extend([tag, m, d, 0])
    n = len(indices)
    states, clocks = (U*n)(), (V*n)()
    dll.walk(r["initial"], r["feedback_mask"], jump, int(r["family"].endswith("lag")),
             r["price_base"], len(probes) // 4, (I*len(probes))(*probes), n,
             (V*n)(*indices), clocks, states)
    return list(zip(indices, clocks, states))


def sampled(i, period, m, n, lag):
    rng = random.Random(i + 37)
    points = {0, 1, 2, 3, 511, 512, period-1, period, period+1, period+2}
    points.update(lag + m*k + j for k in (1, 2, n//2, n-2) for j in (-1, 0, 1)
                  if lag + m*k + j < period)
    points.update(rng.randrange(period) for _ in range(2048))
    return sorted(points)


def calibration(cpu, r, blocks):
    machine = cpu.CPU()
    code = bytes.fromhex(r["hex"]).ljust(256, b"\0")
    def visit():
        for t in range(1, 1025):
            machine.step(code[machine.pc])
            if machine.pc == r["head"]:
                return t
        raise RuntimeError("header")
    assert visit() == r["reset_cost"]
    clocks = 0
    def decode(w):
        return int(f"{w:04b}"[::-1], 2) if r["direction"] == "left" else w
    for k in range(513):
        x = sum(decode(machine.ram[j]) << (4*i) for i, j in enumerate(r["lanes"]))
        assert x == blocks.state(k) and clocks == blocks.prefix(k)
        if k < 512:
            clocks += visit()
    return clocks


def run(i, r, dll, cpu, limit):
    result = dict(index=i, fixture=r["name"], width=r["width"], family=r["family"])
    if r["family"].startswith("coupled"):
        return result | dict(status="nonlinear")
    a, jump = model(r)
    p, factors, period, pair = split(a, r["initial"])
    prelude, base, terms = price_form(r, a)
    result.update(degree=p.bit_length()-1, polynomial=hex(p), components=factors,
                  period=period, partition=pair)
    if not terms:
        return result | dict(status="constant")
    if pair is None:
        return result | dict(status="one_primary")
    m, n = pair
    if n > limit:
        return result | dict(status="above_cap")
    blocks = Blocks(dll, a, r["initial"], m, n, period, prelude, base, terms)
    clocks = calibration(cpu, r, blocks)
    points = sampled(i, period, m, n, blocks.first)
    expected = scalar(dll, r, jump, points)
    assert expected[-3][0] == period and expected[-3][-1] == r["initial"]
    assert blocks.total == expected[-2][1] - expected[1][1]
    stops = []
    for ix, (k, t, x) in enumerate(expected):
        assert blocks.state(k) == x and blocks.prefix(k) == t, (i, k)
        if ix % 8 == 0 or ix > len(expected) - 8:
            assert blocks.stop(t) == k
            stops.append((t, k))
            if t:
                assert blocks.stop(t-1) == k-1
                stops.append((t-1, k-1))
    return result | dict(status="checked", initial_priced_return=prelude, terms=terms,
                         double_base=base, block_count=period // m, orbit_charge=blocks.total,
                         initial_period_charge=expected[-3][1], isa_returns=512,
                         isa_clocks_after_setup=clocks, prefix_checks=len(expected),
                         stop_checks=len(stops), direct_returns=period+2,
                         sampled_forward_sha256=digest(encode(expected)),
                         sampled_stops_sha256=digest(encode(stops)))


def main():
    if not __debug__:
        raise RuntimeError("Enable Python assertions")
    parser = argparse.ArgumentParser()
    parser.add_argument("hyper_id4", type=Path)
    parser.add_argument("--write", type=Path)
    args = parser.parse_args()
    fixture = args.hyper_id4 / "experiments/v3.7/unseen.json"
    reference = args.hyper_id4 / "reference/ID4-3G/verify/id4.py"
    assert digest(fixture.read_bytes()) == INPUT and digest(reference.read_bytes()) == INTERPRETER
    spec = importlib.util.spec_from_file_location("cpu", reference)
    cpu = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cpu)
    source = json.loads(fixture.read_bytes())
    results = []
    with tempfile.TemporaryDirectory() as folder:
        dll = build(folder)
        for i, r in enumerate(source):
            obs = run(i, r, dll, cpu, (1 << 17) - 1)
            print(i, obs["fixture"], obs["status"], obs.get("partition"), flush=True)
            results.append(obs)
    encoded = b"".join(encode(r) + b"\n" for r in results)
    if args.write:
        with args.write.open("xb") as f:
            f.write(encoded)
    else:
        assert encoded == (HERE / "results.jsonl").read_bytes(), "study record differs"
    for name in ("prefix_checks", "stop_checks", "direct_returns", "isa_returns", "isa_clocks_after_setup"):
        print(name, sum(r.get(name, 0) for r in results))
    print("sha256", digest(encoded))


if __name__ == "__main__":
    main()
