import csv
import io
import json
import math
import os
import shlex
import struct
import subprocess
import tempfile
from pathlib import Path


HEADER = struct.Struct('<4I2Q2d')
SAMPLE = struct.Struct('<Q5dB7x')
EPS = 8.8541878128e-12
COX = EPS * 3.9 / 2e-9
K = COX * .045 * 5
CG = COX * 500e-9 * 100e-9
DT = 1 / 3e12


def compile_exe(name, tmp):
    cmd = shlex.split(os.environ.get('CC','cc'))
    path = Path(tmp)/name
    subprocess.run([*cmd, '-std=c17','-O3','-Wall','-Wextra','-Wpedantic','-Werror',
                    name+'.c','-lm','-o',path], check=True)
    return path


def generate(exe, *args):
    return subprocess.run([exe,*args],capture_output=True,check=True).stdout


def close(actual, target, scale=1):
    assert math.isclose(float(actual),target,rel_tol=1e-13,abs_tol=scale*1e-13),(actual,target)


def rz(feeder, transistor, tmp):
    stream = generate(feeder,'--bits','1011','--mode','rz','--edge','linear')
    assert HEADER.unpack_from(stream) == (0x57495245,1,0,0,1000,4000,3e9,DT)
    assert len(stream) == 48+4001*56
    path = Path(tmp)/'test.csv'
    p = subprocess.run([transistor,'--csv',path,'--inspect'],input=stream,capture_output=True,check=True)
    assert not p.stdout and b'SATURATION' in p.stderr and b'CUTOFF' in p.stderr
    summary = json.loads(p.stderr.splitlines()[-1])
    rows = list(csv.DictReader(io.StringIO(path.read_text())))
    assert len(rows)==summary['samples']==4001 and summary['dt_s']==DT
    assert (summary['cutoff'],summary['triode'],summary['saturation'])==(2477,0,1524)
    q0 = 0
    energy = []
    for i, (wire, row) in enumerate(zip(SAMPLE.iter_unpack(stream[48:]),rows,strict=True)):
        cycle,sub = divmod(i,1000)
        bit = int('10110'[cycle])
        v = bit*min(1,sub/25,max(0,(525-sub)/25))
        assert wire[:2]==(i,i*DT) and wire[3:]==(1,0,0,bit)
        close(wire[2],v)
        assert int(row['step'])==i and float(row['time_s'])==i*DT and int(row['bit_val'])==bit
        assert tuple(float(row['V'+pin+'_V']) for pin in 'gdsb')==wire[2:6]
        ov = max(0,v-.35)
        assert row['region']==('SATURATION' if ov>0 else 'CUTOFF')
        q = 2/3*CG*ov
        ic = .5*K*ov*ov
        for pin,dc,ratio in zip('gdsb',(0,ic,-ic,0),(1,-.4,-.6,0),strict=True):
            disp = ratio*(q-q0)/DT
            close(row['Q'+pin+'_C'],q*ratio,CG)
            close(row['I'+pin+'_dc_A'],dc,K)
            close(row['I'+pin+'_disp_A'],disp,K)
            close(row['I'+pin+'_tot_A'],dc+disp,K)
        assert float(row['kcl_err_A'])<1e-18 and float(row['gauss_err_C'])<1e-30
        close(row['heat_W'],ic,K)
        energy.append(ic*DT)
        q0=q
    close(summary['channel_heat_J'],math.fsum(energy),1e-13)
    close(summary['positive_gate_C'],2*CG*.65,CG)
    close(summary['negative_gate_C'],-2*CG*.65,CG)
    close(summary['net_gate_C'],0,CG)
    plate = 2/3*CG*1.2e11
    for i,ratio in [(8,0),(9,.25),(10,1),(25,1),(26,0),(500,0),(501,-1),(516,-1),(517,-.25),(518,0)]:
        close(rows[i]['Ig_disp_A'],ratio*plate,plate)
    for pos,fmt,value in ((0,'I',1),(4,'I',2),(8,'I',15),(12,'I',1),(16,'Q',999),
                          (24,'Q',2**64-1),(32,'d',math.nan),(40,'d',0),
                          (48,'Q',1),(56,'d',1e-12),(64,'d',math.inf),(72,'d',math.nan),
                          (96,'B',2),(97,'B',1),(104,'Q',0)):
        corrupted = bytearray(stream)
        struct.pack_into('<'+fmt,corrupted,pos,value)
        p = subprocess.run([transistor,'--summary-only'],input=corrupted,capture_output=True)
        assert p.returncode==65 and not p.stdout, (pos,fmt,value)
    for corrupted in (stream+b'A',stream[:-1],b'',stream[:47]):
        assert subprocess.run([transistor,'--summary-only'],input=corrupted,capture_output=True).returncode==65
    return summary


def variants(feeder, transistor):
    for args in [['--cycles','0'],['--cycles','-1'],['--cycles',str(2**64)],
                 ['--bits','100X'],['--edge','cos'],['--mode','unknown'],['--low','1'],
                 ['--rise-ps','0'],['--source','inf'],['--high','nan'],['--bits','']]:
        p = subprocess.run([feeder,*args],capture_output=True)
        assert p.returncode==64 and not p.stdout, args
    nrz = generate(feeder,'--bits','10110','--mode','nrz','--edge','cosine')
    assert HEADER.unpack_from(nrz)[2]==5
    raw = [sample[2] for sample in SAMPLE.iter_unpack(nrz[48:])]
    for i,v in enumerate(raw):
        k,s = divmod(i,1000)
        old,now = map(int,'0101100'[k:k+2])
        f = min(1,s*2*math.asin(.6)/(15*math.pi))
        close(v,old+(now-old)*.5*(1-math.cos(math.pi*f)))
    assert all(v==1 for v in raw[3000:4001])
    for p,g,d,s in [('--nmos',1,0,1),('--pmos',0,0,1),('--pmos',0,1,0),('--nmos',1,.2,0)]:
        data = generate(feeder,'--mode','clk','--drain',str(d),'--source',str(s),'--body',str(s))
        rows = subprocess.run([transistor,p],input=data,check=True,capture_output=True)
        row = list(csv.DictReader(io.StringIO(rows.stdout.decode())))[250 if g else 750]
        x = abs(d-s)
        current = K*x*(.65-x/2) if x<.65 else .5*K*.65**2
        close(row['Id_dc_A'],math.copysign(current,d-s),K)
        assert row['region']==('TRIODE' if x<.65 else 'SATURATION')


def clock(feeder, transistor):
    with subprocess.Popen([feeder,'--mode','clk','--cycles','10000'],stdout=subprocess.PIPE) as p:
        out = subprocess.run([transistor,'--summary-only'],stdin=p.stdout,capture_output=True,check=True)
        assert not out.stdout and p.wait()==0
    meta = json.loads(out.stderr)
    assert meta['samples']==10000001 and meta['cutoff']==4920001 and meta['saturation']==5080000
    assert meta['max_kcl_A']<1e-18 and meta['max_gauss_C']<1e-30
    close(meta['positive_gate_C'],10000*(2/3*CG*.65),1e-12)
    close(meta['negative_gate_C'],-10000*(2/3*CG*.65),1e-12)
    close(meta['net_gate_C'],0,1e-12)
    return meta


def main():
    with tempfile.TemporaryDirectory() as tmp:
        feeder,transistor = (compile_exe(name,tmp) for name in ('feeder','transistor'))
        r = rz(feeder,transistor,tmp)
        variants(feeder,transistor)
        c = clock(feeder,transistor)
        close(c['channel_heat_J'],r['channel_heat_J']*10000/3,1e-9)
    print(json.dumps(dict(rz=r,clock=c),separators=(',',':')))


if __name__=='__main__':
    main()
