from collections import Counter
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

STEP = 0x21221211


def histogram():
    data = bytearray.fromhex("91 A4 92 A8 93 AC B0 11 C0 F2 FA")
    for i in range(1, 8):
        digit = (STEP >> (4*i)) & 15
        data.extend((0xb0+i, 0xe3, 0x10+digit, 0xf2, 0x11+digit, 0xc0+i, 0xf2, 0xf8))
    data.extend(bytes.fromhex("B4 AC B7 53 70 E4 F4 F8 00 F7 70 E6 B8 11 C8 F8 F6 B9 11 C9 FB 00 BA 11 CA FB"))
    return bytes(data)


ROMS = {"hist32": histogram(), "fork16": bytes.fromhex("9C A4 97 A8 9B 11 E5 1B E2 56 FB 1C F9")}
HEADS = {"hist32": 4, "fork16": 5}


def check(cpu_type):
    for name, image in ROMS.items():
        head = HEADS[name]
        cpu = cpu_type()
        for _ in range(head):
            cpu.step(image[cpu.pc])
        assert cpu.pc == head
        bins = [0]*3
        lengths = Counter()
        seen = {}
        elapsed = 0
        for n in range(4096):
            initial = cpu.state()
            if initial in seen:
                turns, cost = seen[initial]
                assert name == "fork16" and n-turns == 408 and elapsed-cost == 1839
                print(name, "repeat", turns, n-turns, elapsed-cost)
                break
            seen[initial] = n, elapsed
            for t in range(1, 73):
                cpu.step(image[cpu.pc])
                if cpu.pc == head:
                    break
            assert cpu.pc == head
            elapsed += t
            lengths[t] += 1
            if name == "hist32":
                prev = n*STEP & 0xffffffff
                x = (prev+STEP) & 0xffffffff
                q = ((x >> 16) ^ (x >> 28)) & 15
                k = min(2, q >> 2)
                bins[k] = (bins[k]+1) & 15
                carries = sum((prev % m + STEP % m) >= m for m in (16**j for j in range(1,8)))
                assert t == 71 - carries - (k == 0)
                assert cpu.state()[3] == x + sum(b << (32+4*i) for i,b in enumerate(bins))
            else:
                a,b,c,d = ((initial[1] >> (4*j)) & 15 for j in range(4))
                a += b
                if a >= 16:
                    d = (d+a) & 15
                    assert t == 4
                else:
                    c += d
                    assert t == 6 - (c >= 16)
                    if c < 16:
                        b ^= c
                assert cpu.r == [a & 15, b, c & 15, d]
        else:
            assert name == "hist32"
        print(name, len(image), sorted(lengths.items()))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions")
    ref = Path(sys.argv[1]) / "reference/ID4-3G/verify/id4.py"
    spec = spec_from_file_location("id4ref", ref)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    check(module.CPU)
