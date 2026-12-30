from pathlib import Path
import csv,math,sys,subprocess,json,random,tempfile,struct
from concurrent.futures import ThreadPoolExecutor
from verify.id4 import cases,execute
from tools.harvard import run

def parse(stream,rom,n):
    *lines,summary=[json.loads(line) for line in stream.splitlines()]
    assert len(lines)==n and summary['ok']==1 and summary['steps']==356+1000*n
    assert summary['peak_kcl_A']<=5.e-13 and summary['peak_gauss_C']<1e-24
    assert summary['cycles']==n
    address=0
    for i,(line,(pc,r,f,mem)) in enumerate(zip(lines,execute(rom,n),strict=True),1):
        assert all(math.isfinite(v) for k,v in line.items() if k!='ram')
        assert line['cycle']==i and line['address']==address and line['instruction']==rom.ljust(256,b'\x00')[address]
        state=(line['pc'],line['registers'],line['flags'],int(line['ram'],16))
        assert state==(pc,r,f,mem),(i,address,state,(pc,r,f,mem))
        assert line['margin_V']>=0 and line['peak_kcl_A']<=5.e-13 and 0<=line['data_ready_ps']<330
        balance=line['vdd_fJ']+line['inputs_fJ']-line['heat_fJ']-line['charge_work_fJ']
        assert line['heat_fJ']>=0 and abs(balance-line['balance_fJ'])<1.e-8 and abs(balance)<1.e-4
        address=pc
    return lines,summary

def check_case(item,extra=(),engine='build/cpu_mna'):
    name,image,n=item
    with tempfile.TemporaryDirectory() as tmp:
        dest=Path(tmp)/'rom'
        dest.write_bytes(image)
        result=subprocess.run([engine,'--rom',dest,'--cycles',str(n),'--summary-only',*extra],capture_output=True)
        assert not result.stdout and result.returncode==0,(name,result.stderr[-640:])
        _,s=parse(result.stderr,image,n)
        print(name,len(image),json.dumps(s),flush=True)
        return result.stderr

def handshake():
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)
        rom=bytes.fromhex('9F 11 D2 F0')
        program=path/'test.rom'
        program.write_bytes(rom)
        cycles=4
        args=['--rom',program,'--cycles',str(cycles)]
        a,b=path/'a.csv',path/'b.csv'
        first=subprocess.run(['build/cpu_mna',*args,'--csv',a],check=True,capture_output=True)
        assert not first.stdout
        with (path/'stats').open('wb') as log:assert run(program,cycles,'--csv',str(b),log=log)==0
        assert first.stderr==(path/'stats').read_bytes() and a.read_bytes()==b.read_bytes()
        parse(first.stderr,rom,cycles)
        with a.open() as stream:
            rows=csv.DictReader(stream)
            for j,row in enumerate(rows):
                assert int(row['step'])==j
                assert all(map(math.isfinite,map(float,row.values())))
                assert abs(float(row['time_s'])-j/3.e12)<5.e-24
                k=(j-250)%1000
                assert abs(float(row['clk_V'])-max(0.,min(1.,.5+min(k,500-k,k-1000 if k>=750 else k)/25. if k<750 else .5+(k-1000)/25.)))<1.e-14
                assert float(row['VDD_V'])==1. and float(row['VSS_V'])==0.
                assert float(row['kcl_A'])<=5.e-13
                if j==1355:assert min(float(row[f'R0_{t}_V']) for t in range(4))>.8
            assert j==4355
        binary=subprocess.run(['build/cpu_feeder',program,'1'],input=b'\x00',capture_output=True,check=True).stdout
        assert len(binary)==48+96*1356
        for offset in [0,8,32,48,48+16,48+32,48+96*425+32]:
            q=bytearray(binary)
            q[offset:offset+8]=bytes(8) if offset==48+96*425+32 else struct.pack('<d',2.)
            p=subprocess.run(['build/cpu_mna','--pipe','--summary-only'],input=q,capture_output=True)
            assert p.returncode==65,(offset,p.stderr)
        assert subprocess.run(['build/cpu_mna','--pipe','--summary-only'],input=binary[:-1],capture_output=True).returncode==65
        if sys.platform!='win32':
            alias=path/'alias'
            alias.hardlink_to(program)
            assert subprocess.run(['build/cpu_mna',*args,'--csv',alias],capture_output=True).returncode==64
            try:run(program,cycles,'--csv',alias)
            except ValueError:pass
            else:raise AssertionError('overwrote ROM')
            assert program.read_bytes()==rom
        for bad in [b'',bytes(257)]:
            program.write_bytes(bad)
            assert subprocess.run(['build/cpu_mna',*args,'--summary-only'],capture_output=True).returncode
    print('Harvard bus and integrated ROM match',flush=True)

def suite():
    for case in cases():
        yield case,()
        yield case,('--nominal',)
    for seed in (91617111,972014,33661,612434):
        r=random.Random(seed)
        yield (str(seed),bytes(r.randrange(256) for _ in range(256)),48),()

def main():
    if not __debug__:raise RuntimeError('assertions disabled')
    handshake()
    if '--full' in sys.argv:
        with ThreadPoolExecutor(4) as p:
            jobs=[p.submit(check_case,item,extra) for item,extra in suite()]
            for job in jobs:job.result()
    else:check_case(('store',bytes.fromhex('9F C0 90 B0 A4 F0'),6))

if __name__=='__main__':main()
