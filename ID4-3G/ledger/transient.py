import json
import os
from concurrent.futures import ThreadPoolExecutor
from .audit import coverage
from .backend import check
from .network import ticks
from .physics import TICKS


def trial(job):
    c,matched = job
    s = check(c,matched)
    if not s['checks'] or abs(s['balance_fJ'])>=1e-4 or s['peak_error_fJ']>=1e-6:
        raise AssertionError(s)
    if c.name in ('sram_scratchpad_16x4','dynamic_register_3t','dram_1t1c','mask_rom_8x8','prom_fuse_8x8'):
        if s['ticks']%TICKS:
            raise AssertionError(s)
    return s


def verify():
    circuits = sorted(coverage(),key=lambda c:-len(c.fets)*sum(ticks(t) for t,*_ in c.samples))
    with ThreadPoolExecutor(min(5,os.cpu_count() or 1)) as pool:
        results = list(pool.map(trial,((c,m) for c in circuits for m in (True,False))))
    for s in results:
        print(json.dumps(s))
    totals = {k:sum(s[k] for s in results) for k in ('checks','frames','ticks','iterations')}
    peaks = {k:max(abs(s[k]) for s in results) for k in ('kcl_A','gauss_C','balance_fJ','peak_error_fJ')}
    return dict(runs=len(results),**totals,**peaks)


if __name__=='__main__':
    print(json.dumps(verify()))
