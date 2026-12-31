import importlib.util
import unittest

from benchmarks.workloads import PERIODS, ROMS, ROOT, STATES, mix_digit, ticks32


def interpreter():
    spec = importlib.util.spec_from_file_location("id4_ref", ROOT / "reference/ID4-3G/verify/id4.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.CPU()


class CounterTests(unittest.TestCase):
    def test_periods(self):
        for name, period, first in (("counter32", 22906492224, 4), ("mix32", 57266230592, 50)):
            self.assertEqual(PERIODS[name], period)
            ref = STATES[name]
            for cycle in range(125):
                self.assertEqual(ref(cycle) == ref(cycle + period), cycle >= first)
            for turns in (1, 2, 7, 10000):
                self.assertEqual(ref(first), ref(first + period*turns))

    def test_mix(self):
        x = 0
        for i in range(1, 4113):
            x = (x*2 ^ ((i-1) & 15)) & 15
            self.assertEqual(mix_digit(i), x)
            if i >= 20:
                self.assertEqual(x, mix_digit(i-16))

    def test_every_carry(self):
        for name in ("counter32", "mix32"):
            rom, ref = ROMS[name], STATES[name]
            cpu = interpreter()
            mixed = name == "mix32"
            for width in range(9):
                for increment in (1 << (4*width), 3 << (4*width), (1 << 32) + (1 << (4*width))):
                    n = ticks32(increment-1, mixed)
                    stop = ticks32(increment+1, mixed)
                    cpu.pc, regs, cpu.flags, mem = ref(n)
                    self.assertEqual(cpu.pc, 2)
                    self.assertEqual(mem & 0xffffffff, (increment-1) & 0xffffffff)
                    cpu.r = [regs >> (4*i) & 15 for i in range(4)]
                    cpu.ram = [mem >> (4*i) & 15 for i in range(16)]
                    for t in range(n+1, stop+1):
                        self.assertEqual(cpu.step(rom[cpu.pc]), ref(t), (name, width, t))
                    self.assertEqual(cpu.pc, 2)
                    self.assertEqual(cpu.state()[3] & 0xffffffff, (increment+1) & 0xffffffff)

    def test_long_stops(self):
        for name, expected in (("counter32", (3, 19, 0, 0x37e11d63)),
                               ("mix32", (3, 3614, 4, 0xe165a0bc1))):
            self.assertEqual(STATES[name](5_000_000_000), expected)
