import json
import sys
from decimal import Decimal, getcontext
from statistics import median

getcontext().prec = 60


def require(check):
    if not check:
        raise ValueError('measurement invariant failed')


def review(path):
    with open(path, encoding='utf8') as f:
        data = json.load(f)
    metrics = {}
    cases = {}
    samples = 0
    for item in data['rows']:
        x, measures = item['facts'], item['measures']
        group = x['group']
        cases[group] = cases.get(group, 0) + 1
        times = {}
        for k, v in measures.items():
            require(len(v) == (1 if k in ('first', 'build') else 9))
            require(all(type(n) is int and n > 0 for n in v))
            times[k] = Decimal(median(v))
            samples += len(v)

        def record(name, a, b):
            metrics.setdefault(group + name, []).append(a / b)

        record('Local', times['event'], times['local'])
        if group in ('feedback', 'decline'):
            best = min(times['event'], times['orbit'])
            record('BestControl', best, times['product'])
            record('First', best, times['first'])
            record('Event', times['event'], times['product'])
            record('Auto', times['localSeries'], times['autoSeries'])
            require(0 <= x['skipped'] <= x['dt'])
            require(times['build'] <= times['first'])
            require(x['session']['requests'] == 5)
            if x['span']:
                n = x['dt'] - x['lead']
                require(x['represented'] == n - n % x['span'])
            else:
                require(x['represented'] == 0)
            if group == 'feedback':
                require(0 <= x['farSkipped'] <= x['far'])
                record('Far', min(times['farOrbit'], times['farEvent']), times['farProduct'])
                record('FarEvent', times['farEvent'], times['farProduct'])
    require(cases == dict(feedback=16, decline=4, grid=3, factory=3))
    require(set(metrics) == data['summary'].keys())
    for k, xs in metrics.items():
        summary = data['summary'][k]
        require(summary['n'] == len(xs))
        require(summary['wins'] == sum(x > 1 for x in xs))
        require(summary['ties'] == sum(x == 1 for x in xs))
        product = Decimal(1)
        for x in xs:
            product *= x
        geo = product ** (Decimal(1) / len(xs))
        for name, value in [('min', min(xs)), ('max', max(xs)), ('geo', geo)]:
            require(abs(Decimal(str(summary[name])) / value - 1) < Decimal('6e-10'))
    print(json.dumps(dict(groups=len(metrics), samples=samples, cases=cases)))


if __name__ == '__main__':
    review(sys.argv[1])
