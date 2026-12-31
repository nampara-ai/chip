from pathlib import Path
import json,statistics as st,sys
def analyze(data):
    n=data['batch']
    assert n==1024 and len(data['entries'])==21
    for k in ('ripple32','classify32','scan32'):
        rows=[r for r in data['entries'] if r['name']==k]
        assert [r['trial'] for r in rows]==list(range(7)) and len({r['answers'] for r in rows})==1
        for r in rows:
            assert 0<r['v37_build']<=r['v37_first'][0]<=r['v37_first'][1]
            assert 0<r['lab_build']<=r['lab_outer']
            assert r['v37_index']==8388608
            for name in ('lab_after_build','v37_warmup','v37_batch','lab_warmup','lab_batch'):
                assert 0<r[name][0]<=r[name][1]
        def series(key):
            return [r[key]/1e6 if key.endswith('build') else r[key][0]/n/1e3 for r in rows]
        print(k)
        for field in ['v37_build','lab_build','v37_batch','lab_batch']:
            v=series(field)
            print(field,'median / min / max',*(f'{x:.5f}' for x in [st.median(v),min(v),max(v)]))
        a,b,c,d=[st.median(series(k)) for k in ['v37_build','lab_build','v37_batch','lab_batch']]
        print('ratio of median build times',round(a/b,3),'warm ratio',round(d/c,3),'model crossover',round(1000*(a-b)/(d-c)))
if __name__=='__main__':analyze(json.loads(Path(sys.argv[1]).read_bytes()))
