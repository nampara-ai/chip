from verify.id4 import execute
from pathlib import Path
import subprocess,tempfile,json,sys,math


def main():
    if not __debug__:raise RuntimeError('assertions disabled')
    rom=bytes.fromhex('9F C0 90 B0')
    levels=[]
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'load.rom'
        path.write_bytes(rom)
        for n in (1,2,4,8):
            data=subprocess.check_output([sys.argv[1] if len(sys.argv)>1 else 'build/refine',path,str(n)])
            rows=[json.loads(x) for x in data.splitlines()]
            for row,want in zip(rows,execute(rom,4),strict=True):
                assert tuple(row[x] for x in ('pc','registers','flags','ram'))==want
                assert all(map(math.isfinite,row.values()))
                assert row['kcl_A']<=5.e-13 and row['gauss_C']<1.e-24
                assert abs(row['balance_fJ'])<1.e-4 and row['ready_ps']<330
            vdd=sum(r['vdd_fJ'] for r in rows)
            levels.append((n*1000,vdd,vdd+sum(r['inputs_fJ'] for r in rows),[r['ready_ps'] for r in rows]))
    for intervals,vdd,total,ready in levels:
        delta=max(abs(a-b) for a,b in zip(ready,levels[-1][3],strict=True))
        assert delta<1.
        print(json.dumps(dict(intervals=intervals,vdd_fJ=vdd,all_sources_fJ=total,max_ready_delta_ps=delta)))
    for j in (1,2):
        diff=[abs(b[j]-a[j]) for a,b in zip(levels,levels[1:])]
        assert diff[2]<diff[1]<diff[0] and diff[2]<.005*levels[-1][j]


if __name__=='__main__':main()
