import json
import math
import subprocess
import sys
from collections import defaultdict


def main(exe='build/fanout'):
    out = subprocess.run([exe], capture_output=True, text=True, check=True)
    rows = list(map(json.loads, out.stdout.splitlines()))
    assert len(rows) == 78
    runs = defaultdict(list)
    fixed = {}
    times = ('rise_ps', 'fall_ps', 'tPLH_ps', 'tPHL_ps')
    for row in rows:
        assert all(math.isfinite(x) for x in row.values())
        assert all(row[key] > 0 for key in times)
        assert 0 <= row['peak_kcl_A'] <= 5e-14
        l,f,m = row['length_nm'],row['fanout'],row['matched']
        assert l in (100,12) and f in (1,2,4) and m in (0,1)
        if m:
            for i,j in [('rise_ps','fall_ps'),('tPLH_ps','tPHL_ps')]:
                assert abs(row[i]-row[j]) < 1e-10
        scale = (l/100)**2
        assert math.isclose(row['dt_ps'], scale/(3*row['refinement']), rel_tol=1e-14)
        if row['fixed']:
            assert row['input_ps']==5 and l==12 and row['refinement']==64
            fixed[f,m] = row
        else:
            assert math.isclose(row['input_ps'], 5*scale, rel_tol=1e-14)
            runs[l,f,m].append(row)
    assert len(runs)==12 and len(fixed)==6
    error = 0
    for (l,f,m), trace in runs.items():
        assert [x['refinement'] for x in trace]==[32,64,128,256,512,1024]
        for key in times:
            values = [x[key] for x in trace]
            diff = [abs(x-y) for x,y in zip(values,values[1:])]
            assert all(0 < d2 < d1*.7 for d1,d2 in zip(diff,diff[1:]))
            error = max(error,diff[-1])
            if f>1:
                assert runs[l,f//2,m][-1][key] < values[-1]
            if l==12:
                assert fixed[f,m][key] > values[-1]
                for scaled, ref in zip(values,runs[100,f,m],strict=True):
                    assert math.isclose(scaled,ref[key]*.0144,rel_tol=1e-10)
    assert error < .0005
    print(json.dumps(dict(cases=len(runs),runs=len(rows),max_final_refinement_ps=error,
        peak_kcl_A=max(r['peak_kcl_A'] for r in rows)),separators=(',',':')))


if __name__ == '__main__':
    main(*sys.argv[1:])
