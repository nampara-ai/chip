import json
import math
import sys
from functools import lru_cache
from pathlib import Path
from distant import CPU, ROOT, U64, matches, require, run


class Timer:
    radix = (10, 10, 10, 6, 10, 6, 10, 10, 10, 10)

    def __init__(self):
        self.weights = tuple(math.prod(self.radix[:i]) for i in range(11))

    code = bytes.fromhex(json.loads((ROOT / "tests/weighted.json").read_text())["timer"])

    def ticks(self, n):
        return 6 + 5 * n + sum(7 * ((n + d - 1) // d) for d in self.weights[1:-1]) + (n + self.weights[-1] - 1) // self.weights[-1]

    def digits(self, n):
        return [(-n // d) % r for r, d in zip(self.radix, self.weights)]

    def entry(self, n):
        cpu = CPU()
        for _ in range(6):
            cpu.step(self.code[cpu.pc])
        cpu.ram = self.digits(n)
        return cpu

    def validate(self):
        for i in range(10):
            for k in range(1, 11):
                n = k * self.weights[i]
                cpu = self.entry(n)
                for _ in range(self.ticks(n + 1) - self.ticks(n)):
                    cpu.step(self.code[cpu.pc])
                require(cpu.pc == 6 and cpu.ram == self.digits(n + 1), i, k)
        cpu = CPU()
        for i in range(50000):
            if i % 47 == 0:
                require(cpu.state() == self.state(i), i)
            cpu.step(self.code[cpu.pc])

    @lru_cache(maxsize=4096)
    def state(self, t):
        if t < 6:
            cpu, steps = CPU(), t
        else:
            lo, hi = 0, t // 5 + 1
            while hi - lo > 1:
                mid = (lo + hi) // 2
                if self.ticks(mid) <= t:
                    lo = mid
                else:
                    hi = mid
            prev = max(0, lo - 1)
            cpu, steps = self.entry(prev), t - self.ticks(prev)
        require(0 <= steps < 140, steps)
        for _ in range(steps):
            cpu.step(self.code[cpu.pc])
        return cpu.state()

    def expected(self, schedule, start, limit):
        require(0 <= start <= schedule, start)
        hit = start < schedule <= start + limit
        duration = schedule - start if hit else limit
        return (*self.state(start + duration), duration, 3 if hit else 0)


def main():
    binary = Path(sys.argv[1]).resolve()
    timer = Timer()
    timer.validate()
    for target in (6, 4, 2):
        word = target << 36
        upper = 14 << 36
        watches = [((0, 0, 0, upper), (0, 0, 0, word), 240, 192),
                   ((1, 14, 1, upper | 0x111111111), (1, target, 0, word | 0x111111111), 248, 200),
                   ((0, 0, 0, 15 << 36), (0, 0, 0, word), 240, 192)]
        visit = (8 - target) * timer.weights[9]
        stop = timer.ticks(visit) + 9 * 6 + 4
        expected = timer.state(stop)
        require(matches(expected, timer.code[82], watches) == 3, expected)
        require(timer.state(stop - 1)[3] >> 36 == target + 2 and expected[3] >> 36 == target + 1, stop)
        rows = []
        for start in (0, 3, 6, 8, 17, 101, stop // 3, stop - 100, stop - 1):
            for limit in (stop - start - 1, stop - start, stop - start + 1, U64):
                rows.append((start, (*timer.state(start), limit), timer.expected(stop, start, limit)))
        result = run(binary, 0, timer, watches, rows, stop)
        print(json.dumps(dict(masked_target=target, first=stop, state=expected, queries=len(rows), **result)), flush=True)


if __name__ == "__main__":
    main()
