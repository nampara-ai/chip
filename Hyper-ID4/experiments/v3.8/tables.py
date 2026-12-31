from statistics import geometric_mean,median
from pathlib import Path
import json

here=Path(__file__).resolve().parent
meta,*raw=map(json.loads,(here/'results/race.jsonl').read_bytes().splitlines())
names=list(dict.fromkeys(r['name'] for r in raw))
assert len(names)==16 and len(raw)==88

def group(k,v,e=True):
    return [r for r in raw if r['name']==k and r['version']==v and r['exact']==int(e)]

def native(k,v):
    row,=group(k,v,False)
    return [meta['native']/t for t in row['warm_ns']]

def cost(k,v,key):
    return median(r[key] for r in group(k,v))/1e6

def built(k,v):
    return [r['index'][1]/1e6 for r in group(k,v)]

def warm(k,v):
    return [median(r['warm_ns'])/r['calls']/1e3 for r in group(k,v)]

def interval(a):
    return f"{median(a):.3f} ({min(a):.3f} to {max(a):.3f})"

def table(labels):
    print('| '+' | '.join(labels)+' |')
    print('| --- |'+' ---: |'*(len(labels)-1))

def line(*items):
    print('| '+' | '.join(str(x) for x in items)+' |')

if __name__=='__main__':
    streams=[k for k in names if 'index' in group(k,38)[0]]
    print('# v3.8 paired measurements\n')
    print(f"{meta['model']}, logical CPU {meta['cpu']}, one OpenMP thread. {meta['compiler']}. The [protocol](Protocol.md) and [raw nanoseconds](results/race.jsonl) specify the controls and timing boundaries. All rates are guest clocks per second on this host. Measurements exclude compilation unless explicitly labeled.\n")
    print('## Index construction\n')
    print('Milliseconds, median of five fresh modules with observed range. The build is charged inside the first call that uses the index. v3.7 built at one billion clocks. v3.8 deferred until the following trillion-clock request. The two builders include the reverse lookup. The ratio divides the two medians.\n')
    table(['Program','v3.7 ms','v3.8 ms','Build ratio'])
    for k in streams:
        a,b=built(k,37),built(k,38)
        line(k,interval(a),interval(b),f'{median(a)/median(b):.2f}×')
    print('\n## Indexed queries\n')
    print('Microseconds per call. A trial value is the median of three 2,048-query batch averages after one warmup batch. The reported median and range describe five trials. These are reset queries at varied 64-bit budgets. Caller-supplied resume words can incur additional probes.\n')
    table(['Program','v3.7 µs','v3.8 µs','v3.8 / v3.7'])
    for k in streams:
        a,b=warm(k,37),warm(k,38)
        line(k,interval(a),interval(b),f'{median(b)/median(a):.3f}×')
    print('\n## First exact call after compilation\n')
    print('Milliseconds at one billion clocks with one expected request. Compilation and loading have separate columns. For the three streams each column reports a median of five calls on fresh modules. Each other row has one observation per column. Very short calls are sensitive to timer resolution and dispatch.\n')
    table(['Program','Compile 3.7','Compile 3.8','Call 3.7','Call 3.8'])
    for k in names:
        line(k,*(f'{cost(k,v,t):.6f}' for t in ['compile_ns','first_ns'] for v in [37,38]))
    print('\n## Native execution\n')
    print('Billions of guest clocks per second. One warmup and five measured calls on a single module per version and image. Each call starts at reset, runs one billion guest clocks and has zero analytical debits. The range is the minimum and maximum of the five warm calls.\n')
    table(['Program','v3.7 GHz','v3.8 GHz','v3.8 / v3.7'])
    for k in names:
        a,b=native(k,37),native(k,38)
        line(k,interval(a),interval(b),f'{median(b)/median(a):.3f}×')
    geom=[geometric_mean(median(native(k,v)) for k in names) for v in [37,38]]
    line('Geometric mean',*(f'{x:.3f}' for x in geom),f'{geom[1]/geom[0]:.3f}×')
    print('\nThe native comparison uses one measurement pass per program and version. CPU scheduling, turbo frequency, generated code placement and compilation variability affect the observations. The ranges describe the sample. No statistical equivalence or fixed minimum hardware rate is implied.')
    from interleave import analyze
    print('\n## Supplemental alternating trials\n')
    print('The spread in the primary run motivated this follow-up. Both modules were resident and warm. In each of eight pairs the versions ran back to back, with order reversed on alternate pairs. Wall measurements time the callback loop. The thread CPU clock brackets the foreign-function call, including its small harness overhead. Indexed batches contain 16,384 calls each. Each native call executes one billion clocks. Data below are medians. [Raw alternating records](results/interleave.jsonl).\n')
    analyze()
