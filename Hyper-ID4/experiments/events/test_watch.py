from pathlib import Path
import subprocess
import sys


def require(x):
    if not x:
        raise AssertionError("watch contract")


APP = Path(sys.argv[1]).resolve()
ROM = Path(__file__).resolve().parents[2] / "roms/ram64.rom"
MAX = (1 << 64) - 1


def call(cycles, cap, start, *watch, bad=False):
    q = subprocess.run([APP, ROM, str(cycles), str(cap), start, *watch],
                       capture_output=True, text=True)
    if bad:
        require(q.returncode == 2 and not q.stdout and q.stderr)
        return
    require(q.returncode == 0)
    result, *parts = q.stdout.split()
    data = dict(s.split("=") for s in parts)
    elapsed, hits = int(data["elapsed"]), int(data["hits"], 16)
    require(int(data["scalar"]) + int(data["blocks"]) <= cap)
    require(int(data["scalar"]) + int(data["certified"]) == elapsed <= cycles)
    require(result == ("event" if hits else "deadline" if elapsed == cycles else "paused"))
    return elapsed, hits, data["state"]


watch = "cf,50,8/f,*,*"
start = "4d,1000,3,4000000000000000"
require(call(MAX, 0, start, watch) == (0, 0, start))
require(call(MAX - 1, 512, start, watch) == (MAX - 1, 0, "4f,1008,c,7000000000000000"))
require(call(MAX, 512, start, watch, "c0/f0,*,*,8/8,8000000000000000/8000000000000000") ==
        (MAX, 3, "50,1008,c,8000000000000000"))
t, mask, resume = call(MAX, 16, start, watch)
require(0 < t < MAX and not mask)
require(call(MAX - t, 512, resume, watch) == (MAX - t, 1, "50,1008,c,8000000000000000"))
require(call(100, 100, "reset", *(["*,*,*,*,*"] * 64)) == (1, MAX, "01,0001,0,0000000000000000"))
require(call(100, 100, "reset", "c0,*,*,*,*") == (5, 1, "05,1001,0,0000000000000001"))
for bad in (MAX + 1, "", "-1", "3z", " 1"):
    call(bad, 1, start, bad=True)
for bad in ("*,*,*,*", "*,*,*,*,", "100,*,*,*,*", "1/,*,*,*,*", "*,*,*,10,*", "*,*,*,*,1/fffffffffffffffff"):
    call(1, 1, start, bad, bad=True)
call(1, 1, start, *([watch] * 65), bad=True)
print("watch CLI passed")
