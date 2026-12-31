import hashlib
import importlib.util
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
EXE = ROOT / 'build/hyper_cpu'
spec = importlib.util.spec_from_file_location('scalar', ROOT / 'reference/ID4-3G/verify/id4.py')
scalar = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(scalar)

def active():
    if hashlib.sha256(EXE.read_bytes()).hexdigest() != json.loads((HERE/'FROZEN.json').read_text())['binary']:
        raise RuntimeError('Frozen binary required')
    for row in json.loads((HERE/'domain.json').read_text()):
        if row['routing'] == 'reverse':
            yield row


def clock(row):
    p = row['period']
    total = row['base']*p
    for m, z, d in row['terms']:
        zeros = (1 << (row['width']-m.bit_count()))-1
        total += d*(zeros if z else p-zeros)
    return total


def budgets(row):
    arbitrary = int.from_bytes(hashlib.sha256(bytes.fromhex(row['hex'])).digest()[:8], 'big')
    return [10**9, 2**64-1, arbitrary, row['head']+clock(row)-1]


def collect(folder):
    for row in active():
        for t in budgets(row):
            data = subprocess.check_output([EXE, '--exact', '--hex', row['hex'], '--cycles', str(t)],
                                           cwd=ROOT, timeout=15)
            (folder/f"{row['name']}_{t}.json").write_bytes(data)
            print(row['name'], t, flush=True)


def expected(row, oracle):
    ts = budgets(row)
    period = clock(row)
    offsets = [(t-row['head']) % period for t in ts]
    inputs = [row['width'], int(row['direction']=='left'), row['mask'], row['initial'],
              row['base'], len(row['terms'])]
    inputs += [int(a) for term in row['terms'] for a in term] + offsets
    lines = subprocess.check_output([oracle], input=' '.join(map(str, inputs)), text=True).splitlines()
    if len(lines)!=5 or int(lines.pop())!=period:
        raise RuntimeError('Clock inconsistency')
    located = dict()
    for line in lines:
        i, k, x, t, price = map(int, line.split())
        located[i] = (k,x,t,price)
    for i,budget in enumerate(ts):
        k,x,t,price = located[i]
        tail = offsets[i]-t
        image = bytes.fromhex(row['hex']).ljust(256, b'\0')
        cpu = scalar.CPU()
        cpu.pc = row['head']
        cpu.flags = 1
        for j,a in enumerate(row['cells']):
            cpu.ram[a] = (x >> (4*j)) & 15
        for _ in range(tail):
            cpu.step(image[cpu.pc])
            if cpu.pc == row['head']:
                raise RuntimeError('Early return')
        pc, regs, flags, ram = cpu.state()
        yield dict(name=row['name'], cycles=budget, orbit_ticks=period, orbit_index=k,
                   prefix=t, tail=tail, price=price, expected=dict(pc=pc,registers=regs,flags=flags,ram=f'{ram:016x}'))


def verify(folder):
    oracle = folder/'orbit'
    subprocess.run(['cc','-O3','-std=c11',HERE/'domain_verify.c','-o',oracle],check=True)
    records = []
    for row in active():
        for rec in expected(row, oracle):
            raw = json.loads((folder/f"{row['name']}_{rec['cycles']}.json").read_text())
            rec['actual'] = {key:raw[key] for key in rec['expected']}
            rec['skipped'] = raw['skipped_cycles']
            rec['jit_cycles'] = raw['l4_jit_cycles']
            rec['ok'] = (rec['actual']==rec['expected'] and raw['mode']=='exact_state' and
                         rec['skipped']>0 and rec['skipped']+rec['jit_cycles']==raw['cycles']==rec['cycles'])
            records.append(rec)
    (HERE/'results/domain_verify.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in records))
    print(sum(r['ok'] for r in records), 'of',len(records),'passed')
    if len(records)!=24 or not all(r['ok'] for r in records):
        raise RuntimeError('Check recorded failures')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as temp:
        collect(Path(temp))
        verify(Path(temp))
