import json
import unittest
from fractions import Fraction as Q
from itertools import product
from . import backend, memory
from .network import Circuit
from .physics import FF, STORAGE, VDD, VM, Pins, v7


class MemoryTests(unittest.TestCase):
    def test_fuses(self):
        for old, mask in product(range(256), repeat=2):
            fuse = memory.FuseImage(2, 8)
            fuse.pulse(0, old)
            fuse.pulse(1, 255 ^ old)
            fuse.pulse(0, mask)
            self.assertEqual(fuse.read(0), old | mask)
            snapshot = fuse.image()
            fuse.pulse(0, mask)
            self.assertEqual(fuse.image(), snapshot)
            self.assertEqual(snapshot, (old | mask, 255 ^ old))

    def test_scratchpad(self):
        ram = memory.IdealMemory(16, 4)
        contents = [0]*16
        for offset, row in product(range(16), repeat=2):
            pattern = (offset + 7*row) % 16
            contents[row] = pattern
            ram.write(row, pattern)
            for addr, expected in enumerate(contents):
                self.assertEqual(ram.read(addr), expected)
                for i, cell in enumerate(ram.rows[addr]):
                    self.assertEqual(cell.read(), (expected >> i) & 1)

    def test_sense_threshold(self):
        ram = memory.IdealMemory(2, 4)
        for row, i in product(range(2), range(4)):
            ram.write(row, 10)
            cell = ram.rows[row][i]
            cell.write(VM)
            with self.assertRaises(ArithmeticError):
                ram.read(row)
            for sign in (-1, 1):
                cell.write(VM + sign*Q(1,10**20))
                expected = (10 & ~(1<<i)) | (int(sign>0)<<i)
                self.assertEqual(ram.read(row), expected)
                self.assertEqual(ram.read(row), expected)

    def test_forbidden(self):
        ram = memory.IdealMemory(16, 4)
        prom = memory.FuseImage(16, 4)
        for addr, data in ((-1, 1), (0, 16), (16, 1), (0, -1)):
            with self.assertRaises(ValueError):
                ram.write(addr, data)
            with self.assertRaises(ValueError):
                prom.pulse(addr, data)
        for arg in (-1, Q(66,100)):
            with self.assertRaises(ValueError):
                memory.dram_share(arg)
            with self.assertRaises(ValueError):
                memory.dram_share(0, arg)
        with self.assertRaises(ValueError):
            memory.bootstrap_voltage(0, -1)
        with self.assertRaises(ValueError):
            memory.bootstrap_voltage(0, 1, load=0)

    def test_sram_read_disturb(self):
        c = Circuit('sram_clamp')
        word = c.input('word')
        for initial in (0, 1):
            pins = memory.sram_cell(c, word, c.hi, c.hi, initial)
            c.output('low'+str(initial), pins[initial])
            c.output('high'+str(initial), pins[1-initial])
        self.assertEqual(len(c.fets), 12)
        c.test({'word':1}, {}, 300)
        for matched in (True, False):
            pull = v7(1, memory.SRAM_PULL_DOWN, matched)
            access = v7(1, memory.SRAM_ACCESS, matched)

            def current(v):
                return pull.evaluate(Pins(1,v,0)).dc.d + access.evaluate(Pins(1,v,1)).dc.d

            low, high = Q(0), VM
            self.assertLess(current(low), 0)
            self.assertGreater(current(high), 0)
            for _ in range(72):
                mid = (low+high)/2
                if current(mid) > 0:
                    high = mid
                else:
                    low = mid
            expected = (low+high)/2
            self.assertLess(abs(current(expected)), Q(1,10**22))
            self.assertAlmostEqual(float(expected), 0.1192772224, delta=1e-10)
            self.assertLess(expected, pull.threshold)
            frame, = backend.simulate(c, matched)
            for initial in (0, 1):
                self.assertAlmostEqual(frame['low'+str(initial)][0], float(expected), delta=1.6e-9)
                self.assertAlmostEqual(frame['high'+str(initial)][0], 1., delta=1.6e-9)

    def test_dram_conservation(self):
        for matched, drive, cell, line in product((True,False), (1,2,4), range(14), range(14)):
            gate = v7(1,drive,matched)
            start, bit = Q(cell,20), Q(line,20)
            shared = memory.dram_share(start,bit,matched=matched,drive=drive)
            cs, cb = 30*FF+drive*STORAGE, 24*FF+drive*STORAGE
            off = gate.evaluate(Pins(0,start,bit))
            on = gate.evaluate(Pins(1,shared,shared))
            self.assertEqual(cs*start+cb*bit+off.charge.d+off.charge.s,
                             (cs+cb)*shared+on.charge.d+on.charge.s)
            self.assertLessEqual(shared, VDD-gate.threshold)
            self.assertGreaterEqual(shared, min(start,bit))

    def test_dram_transient(self):
        c = Circuit('dram_share')
        word = c.input('word')
        pairs = list(product((Q(0), Q(3,10), Q(3,5)), (Q(1,4), VM)))
        for i, (stored, precharged) in enumerate(pairs):
            bit = c.seed(c.node(), precharged)
            c.cap(bit, c.lo, 24)
            cell = c.seed(memory.dram_cell(c,word,bit), stored)
            c.output(str(i), [bit,cell])
        c.test({'word':1}, {}, 1200)
        for matched in (True,False):
            frame, = backend.simulate(c, matched)
            for i, (stored, precharged) in enumerate(pairs):
                expected = memory.dram_share(stored,precharged,matched=matched)
                for actual in frame[str(i)]:
                    self.assertAlmostEqual(actual, float(expected), delta=1.6e-9)

    def test_bootstrap_exact(self):
        count = 0
        for matched, x, d, coupling in product((True,False), (0,2,7,9,13,15,20), (-1,0,1,4), (1,5,10)):
            n, p = v7(1,matched=matched), v7(-1,matched=matched)
            a, step = Q(x,20), Q(d,4)
            b = memory.bootstrap_voltage(a, step, coupling, matched=matched)

            def total(v, clock):
                gate = n.evaluate(Pins(v,0,0)).charge.g + p.evaluate(Pins(v,1,1)).charge.g
                return gate+(2*FF+STORAGE)*v+coupling*FF*(v-clock)

            self.assertEqual(total(a,0), total(b,step))
            self.assertEqual(memory.bootstrap_voltage(b,-step,coupling,matched=matched),a)
            count += 1
        self.assertEqual(count, 168)

    def test_bootstrap_transient(self):
        for matched in (True, False):
            frames = backend.simulate(memory.bootstrap_case(), matched)
            self.assertEqual(len(frames), 16)
            gates = [r['gate'][0] for r in frames]
            for k in range(4):
                initial, boosted, restored = gates[4*k+1:4*k+4]
                target = memory.bootstrap_voltage(Q.from_float(initial), 1, matched=matched)
                self.assertGreater(boosted, 1.)
                self.assertAlmostEqual(boosted, float(target), delta=1.6e-9)
                self.assertAlmostEqual(initial, restored, delta=1.6e-9)


def verify():
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(MemoryTests)
    result = unittest.TextTestRunner().run(suite)
    if not result.wasSuccessful():
        raise AssertionError((result.errors,result.failures))
    return dict(memory_tests=result.testsRun)


if __name__=='__main__':
    print(json.dumps(verify()))
