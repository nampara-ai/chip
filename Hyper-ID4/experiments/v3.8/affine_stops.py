from driver import *
import subprocess

def check():
    root=HERE/'blind/results'
    programs=json.loads((root/'cases.json').read_bytes())
    release=list(map(json.loads,(root/'release.jsonl').read_text().splitlines()))
    num=0
    for pg,run in zip(programs,release,strict=True):
        require(pg['name']==run['name'],'order')
        if not pg['distant'] or run['large_completed'] or 'affine' not in run['plans'].values():continue
        require(run['long']['debit']>0,'activity')
        for n,*expected in pg['distant']:
            row=json.loads(subprocess.check_output([ROOT/'build/hyper_cpu','--hex',pg['hex'],'--exact','--cycles',str(n)],timeout=30))
            require(row['skipped_cycles']+row['l4_jit_cycles']==n and row['skipped_cycles']>0 and row['l4_stream_bytes']==0,'budget')
            actual=[row['pc'],row['registers'],row['flags'],int(row['ram'],16)]
            require(actual==expected,pg['name'],n,actual,expected)
            print(json.dumps(dict(name=pg['name'],budget=n,state=actual,debit=row['skipped_cycles'])))
            num+=1
    require(num==8,'affine controls')

if __name__=='__main__':check()
