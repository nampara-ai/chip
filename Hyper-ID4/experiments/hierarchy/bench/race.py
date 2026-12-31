import hashlib
import json
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
EVENTS = BASE.parent / 'events'
sys.path.insert(0, str(EVENTS))
from distant import Timeline, U64, require
from timing import IMAGES, CASES, FLAGS, monitor, validate
from paired import registers, emitted_bodies

MODES = ('register', 'step', 'frozen', 'compose', 'auto', 'forecast', 'fresh')
KEYS = ('image row method n uses setup_cpu setup_wall cpu wall ram regs pc flags hits elapsed '
        'certified scalar blocks jumping queries cache_hits evictions builds powers bindings '
        'failures stepped_calls compiled_calls certificates bytes levels nodes').split()
NAMES = list(IMAGES) + ['ram64/store', 'borrow64/quiet', 'ram64/switch', 'borrow64/switch']
MASK = [U64, 65535, 255, 15]
ORDER = (1, 2, 3, 4, 1, 4, 3, 2, 1)


def fixed():
    data = json.loads((EVENTS / 'results/timing.json').read_text())
    for (name, mode), r in zip(CASES[:-1], data['results'][:-1], strict=True):
        validate(r)
        require((name, mode) == (r['name'], r['mode']))
        final = [r[k] for k in ('ram', 'regs', 'pc', 'flags')]
        yield dict(initial=[U64 if mode == 2 else 0, 0, 0, 0], final=final, limit=100000000 if mode else 1000003,
                   hits=r['hits'], elapsed=r['elapsed'], key=0)


def switches(borrow):
    rom = bytes.fromhex(IMAGES['borrow64' if borrow else 'ram64'])
    model = Timeline(rom, 0, 16, borrow, False)
    for j, ordinal in enumerate(ORDER):
        digit = 15 - ordinal if borrow else ordinal
        watches = [[[0, 15, 0, 0], [0, digit, 0, 0], 255, 197],
                   [[15 << 20, 0, 0, 0], [digit << 20, 0, 0, 0], 255, 197]]
        if j == 8:
            cpu = model.entry(0)
            cpu.r[model.reg] = 2
            initial = cpu.state()
            for _ in range(8192):
                op = rom[cpu.pc]
                post = cpu.step(op)
                require(op != 197)
            final = cpu.state()
            elapsed, hits, limit = 8192, 0, 8192
        else:
            offset = model.ticks(4096 * j)
            initial = model.state(offset)
            n = (ordinal << 20) - 1
            clock = model.ticks(n) + (4 + borrow) * 5 + 3
            final = model.state(clock)
            require(final[0] == 5 * (5 + borrow) + 5 and rom[final[0]-1] == 197)
            require(final[1] & 15 == final[3] >> 20 & 15 == digit)
            elapsed, hits, limit = clock - offset, 3, 27000000
        def packed(s):
            return [s[3], s[1], s[0], s[2]]
        require(0 < elapsed <= limit)
        yield dict(initial=packed(initial), final=packed(final), hits=hits, elapsed=elapsed,
                   limit=limit, key=ordinal-1, watches=watches)


def schedule():
    return list(fixed()) + list(switches(False)) + list(switches(True))


def initializer(values):
    return '{' + ','.join(str(v) + 'ULL' if isinstance(v, int) else initializer(v) for v in values) + '}'


def batch(r):
    return min(65536, (2000005 + r['elapsed']) // r['elapsed'])


def compile_trial(path, tasks):
    targets = path / 'targets'
    subprocess.run(['gcc', *FLAGS, '-DWITNESS', EVENTS/'paired.c', '-o', targets], check=True)
    output = subprocess.check_output([targets], text=True, input='\n'.join(IMAGES.values()))
    regs = emitted_bodies(path)
    header = []
    starts = [list(map(int, line.split())) for line in output.splitlines()] + [[198], [198]]
    for i, (r, start) in enumerate(zip(tasks[:18], starts, strict=True)):
        name, mode = CASES[i]
        op = start[0]
        condition = '1'
        if not mode:
            require(r['final'] == start[1:])
            ram, word, pc, flags = start[1:]
            condition = f's.pc == {pc} && s.regs == {word} && s.flags == {flags} && s.ram == {ram}ULL'
        r['watches'] = [[MASK, r['final'], 255, op] if not mode else [[0]*4, [0]*4, 255, op]]
        lines = []
        for line in monitor(i, IMAGES[name]).splitlines():
            observed = re.search(r'match\(s,(\d+),w\)', line)
            if observed:
                if int(observed[1]) != op:
                    continue
                line = line.replace(observed[0], condition)
            lines.append(line)
            if line.startswith('static Id4Run'):
                lines.append('    (void)w;')
        header.extend(registers(lines, regs))
    header.append('static Monitor monitors[] = {' + ','.join(f'run{i}' for i in range(18)) + '};')
    header.append('static const Id4Rom roms[] = {')
    for name in NAMES:
        image = bytes.fromhex(IMAGES[name.split('/')[0]])
        header.append(initializer([image, len(image), 0]) + ',')
    header.append('};')
    header.append('static const unsigned batch[] = ' + initializer([batch(r) for r in tasks[:18]]) + ';')
    header.append('static const Task tasks[] = {')
    for r in tasks:
        header.append(initializer([r[k] for k in ('initial', 'final', 'watches', 'limit', 'elapsed', 'hits', 'key')]
                                  + [len(r['watches'])]) + ',')
    header.append('};')
    (path / 'trials.h').write_text('\n'.join(header) + '\n')
    exe = path / 'clock'
    subprocess.run(['gcc', *FLAGS, '-finline-limit=16000', '-I', path, HERE/'clock.c',
                    BASE/'runtime.c', '-o', exe], check=True)
    return exe


def order(tasks):
    for i, r in enumerate(tasks[:18]):
        for p in range(6):
            n = batch(r) if p else 1
            left = (6-p)*n if p else 1 + 5*batch(r)
            for k in range(6):
                method = (i + (5-k if p%2 else k)) % 6
                yield i, i, method, n, left if method == 5 else 1
    for i in (18, 19):
        for j in range(9):
            for k in range(6):
                method = 1 + (i - 18 + (5-k if j%2 else k)) % 6
                yield i, 18 + 9*(i-18) + j, method, 1, 8-j if method == 5 and j < 8 else 1


def summarize(samples):
    fields = ('certified', 'scalar', 'blocks', 'jumping')
    report = {k: sum(s[k] for s in samples) for k in fields}
    report['n'] = sum(s['n'] for s in samples)
    for which in ('cpu', 'wall'):
        total = [s[which]+s['setup_'+which] for s in samples]
        report[which+'_first_ns'] = total[0]
        report[which+'_total_ns'] = sum(total)
        if samples[0]['image'] < 18:
            report[which+'_warm_ns'] = statistics.median(s[which]/s['n'] for s in samples[1:])
        else:
            report[which+'_distinct_ns'] = sum(total[:4])
            report[which+'_repeated_ns'] = sum(total[4:8])
    return report


def verify(doc):
    tasks = schedule()
    require(doc['names'] == NAMES and doc['methods'] == list(MODES) and doc['columns'] == KEYS)
    for i, (a, b) in enumerate(zip(tasks, doc['tasks'], strict=True)):
        if i < 18:
            w, = b['watches']
            require(w[:3] == ([MASK, a['final'], 255] if i < 16 else [[0]*4, [0]*4, 255]))
            require(0 <= w[3] <= 255 and (i < 16 or w[3] == 198))
            a['watches'] = [w]
        require(a == b, i)
    groups = {name: {} for name in NAMES}
    for case, values in zip(order(tasks), doc['samples'], strict=True):
        i, row, m, n, uses = case
        require(all(type(k) is int and 0 <= k <= U64 for k in values), case)
        require(tuple(values[:5]) == case, case)
        s = dict(zip(KEYS, values, strict=True))
        r = tasks[row]
        require(values[9:15] == [*r['final'], r['hits'], r['elapsed']], case)
        require(n * r['elapsed'] == s['certified']+s['scalar'], case)
        require(s['jumping'] <= n and s['jumping'] <= s['blocks'] <= s['certified'], case)
        require(bool(s['jumping']) == bool(s['blocks']) == bool(s['certified']), case)
        if m in (0, 1) or i >= 18 and (row-18)%9 == 8:
            require(s['certified'] == 0, case)
        sample = groups[NAMES[i]].setdefault(MODES[m], [])
        if m == 0:
            require(not any(values[19:]) and not any(values[5:7]), case)
        elif m == 2:
            require(s['builds'] == len({r['key'], *(tasks[prev['row']]['key'] for prev in sample)}))
            require(s['bytes'] > 0 and not s['queries'], case)
        else:
            prev = sample[-1] if sample and m != 6 else {key: 0 for key in KEYS}
            require(s['queries'] == prev['queries'] + n and s['stepped_calls'] + s['compiled_calls'] == s['queries'], case)
            require(s['compiled_calls'] == prev['compiled_calls'] + s['jumping'], case)
            require(s['cache_hits'] <= s['queries'] and s['bytes'] and s['levels'] <= 64, case)
            require(all(prev[k] <= s[k] for k in KEYS[19:29]), case)
        sample.append(s)
    return {name: {method: summarize(samples) for method, samples in group.items()} for name, group in groups.items()}


def check(doc):
    require(doc['summary'] == verify(doc))
    for column in (0, 3, 9, 13, 14, 15, 18, 19):
        doc['samples'][0][column] ^= 1
        try:
            verify(doc)
        except (AssertionError, ValueError):
            pass
        else:
            raise RuntimeError(('missed mutation', column))
        finally:
            doc['samples'][0][column] ^= 1


def main():
    if len(sys.argv) == 2:
        doc = json.loads(Path(sys.argv[1]).read_text())
        check(doc)
        print('Verified',len(doc['samples']),'batches and 8 corruptions')
        return
    require(os.getenv('OMP_NUM_THREADS') == '1' and len(os.sched_getaffinity(0)) == 1)
    doc = dict(names=NAMES, methods=list(MODES), columns=KEYS, tasks=schedule(), flags=FLAGS+['-finline-limit=16000'],
               host=next(x.split(':')[1].strip() for x in Path('/proc/cpuinfo').read_text().splitlines()
                         if x.startswith('model name')), core=list(os.sched_getaffinity(0))[0],
               gcc=subprocess.check_output(['gcc','--version'],text=True).splitlines()[0])
    with tempfile.TemporaryDirectory() as temp:
        start = time.monotonic_ns()
        exe = compile_trial(Path(temp), doc['tasks'])
        doc['build_wall_ns'] = time.monotonic_ns() - start
        doc['source_sha256'] = hashlib.sha256((Path(temp)/'trials.h').read_bytes()).hexdigest()
        proc = subprocess.run([exe], check=True, stdout=subprocess.PIPE, text=True)
    doc['samples'] = [list(map(int, line.split())) for line in proc.stdout.splitlines()]
    doc['summary'] = verify(doc)
    check(doc)
    print(json.dumps(doc, separators=(',',':')))


if __name__ == '__main__':
    main()
