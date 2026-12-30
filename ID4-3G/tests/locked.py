import csv
import io
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path


def level(cycle, step, steps, phase, phases, rate, slew, bits, cosine):
    scale = phases * steps
    t = (cycle * steps + step) * phases * rate - 2 * phase * steps
    index, within = divmod(t, scale)
    if within * 2 >= scale:
        index += 1
        within -= scale
    prev, cur = (int(bits[(index + offset) % len(bits)]) for offset in (-1, 0))
    dt = (1000 * within) / (3 * scale * rate * slew)
    x = min(1, max(0, .5 + .6 * dt))
    if cosine:
        x = .5 + .5 * math.sin(max(-math.pi/2, min(math.pi/2, 2 * math.asin(.6) * dt)))
    return prev + (cur - prev) * x


def check(exe, *args, path=None):
    cmd = [exe, *args]
    if path:
        cmd.extend(['--csv', path])
    out = subprocess.run(cmd, capture_output=True, text=True, check=True)
    meta = json.loads(out.stderr)
    if path:
        assert not out.stdout
    rows = list(csv.DictReader(io.StringIO(path.read_text() if path else out.stdout)))
    steps = meta['steps_per_cycle']
    phases = meta['phases']
    start = meta['start_cycle']
    cycles = meta['cycles']
    cosine = meta['edge'] == 'cosine'
    memory = args[args.index('--memory') + 1] if '--memory' in args else '10'
    link = args[args.index('--link') + 1] if '--link' in args else '10'
    assert len(rows) == meta['samples'] == (steps * cycles + 1) * phases
    assert meta['clock_hz'] == 3_000_000_000 and meta['power_hz'] == 0
    assert meta['memory_hz'] == [6_000_000_000, 4_500_000_000]
    assert meta['ddr_bps'] == [12_000_000_000, 9_000_000_000]
    assert meta['nyquist_hz'] * 2 == meta['link_bps'] == 225_000_000_000
    assert meta['link_loss_V'] == meta['differential_error_V'] == meta['route_error_V'] == 0
    assert meta['dt_s'] == 1 / (3_000_000_000 * steps)
    for i, row in enumerate(rows):
        tick, phase = divmod(i, phases)
        cycle, step = divmod(tick, steps)
        cycle += start
        assert (int(row['cycle']), int(row['step']), int(row['phase'])) == (cycle, step, phase)
        assert float(row['elapsed_s']) == tick * meta['dt_s']
        assert float(row['VDD_V']) == 1 and float(row['VSS_V']) == 0 and float(row['VM_V']) == .5
        assert row['core_V'] == row['route_V']
        assert row['txp_V'] == row['rxp_V'] and row['txn_V'] == row['rxn_V']
        assert float(row['txp_V']) + float(row['txn_V']) == 1
        for key, rate, domain, bits in (('core', 2, 'core', '10'), ('strobe6', 4, 'memory', '10'),
              ('strobe45', 3, 'memory', '10'), ('ddr12', 4, 'memory', memory),
              ('ddr9', 3, 'memory', memory), ('nyquist', 75, 'link', '10'), ('txp', 75, 'link', link)):
            phi = phase if domain == 'memory' else 0
            ref = level(cycle, step, steps, phi, phases, rate, meta[domain + '_ps'], bits, cosine)
            actual = float(row[key + '_V'])
            assert 0 <= actual <= 1 and abs(ref - actual) < 1.e-15, (i, key, ref, actual)
    return meta, rows


def main(exe='build/locked'):
    basic, rows = check(exe)
    assert basic['cycles'] == 2 and basic['steps_per_cycle'] == 1000
    for key, count in [('core', 2), ('strobe6', 4), ('strobe45', 3), ('nyquist', 75)]:
        lane = [float(r[key + '_V']) for r in rows]
        assert lane[0] == lane[-1] == .5 and lane[1] > .5
        assert sum(a <= .5 < b for a,b in zip(lane, lane[1:])) == count
        assert sum(a >= .5 > b for a,b in zip(lane, lane[1:])) == count
        assert abs(math.fsum(lane[:-1])-1000) < 1.e-12
    with tempfile.TemporaryDirectory() as temp:
        for edge in ('linear', 'cosine'):
            _, high = check(exe, '--subdivide', '4', '--edge', edge, path=Path(temp)/'wave.csv')
            for key, half in [('core',30), ('strobe6',30), ('strobe45',30), ('nyquist',6)]:
                center = 4000
                a,b = [float(high[center+i][key+'_V']) for i in (-half, half)]
                if key in ('strobe45','nyquist'):
                    a,b = b,a
                assert abs(a-.2) < 1.e-15 and abs(b-.8) < 1.e-15
            check(exe, '--start-cycle', str(2**64-3), '--phases', '7', '--memory', '10011',
                  '--link', '11010', '--core-ps', '3.33', '--memory-ps', '8.33',
                  '--link-ps', '.5', '--edge', edge)
    for args in [['--phases','0'],['--phases','1025'],['--subdivide','1000001'],['--cycles','0'],
                 ['--memory',''],['--memory','0x1'],['--link','x'],['--link-ps','1.50001'],
                 ['--edge','saw'],['--start-cycle',str(2**64-2)],['--start-cycle','-1'],
                 ['--cycles',str(2**64-1)],['--core-ps','16.68'],['--memory-ps','nan']]:
        p = subprocess.run([exe, *args, '--summary-only'], capture_output=True, timeout=3)
        assert p.returncode == 64 and not p.stdout, args
    print(json.dumps(basic, separators=(',', ':')))


if __name__ == '__main__':
    main(*sys.argv[1:])
