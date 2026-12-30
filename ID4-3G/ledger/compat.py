from hashlib import sha256
from sys import byteorder,argv
from array import array
from pathlib import Path
from subprocess import Popen, PIPE, run
from tempfile import TemporaryDirectory,TemporaryFile
from tools.id4 import Net
from .network import Circuit
from .backend import ROOT,layout,compile_c,source
from .physics import FETCH_TICK,TICKS

ARCHIVED_HEADER = 'd15c56cb4d9732f1dbd799696534491008c3e59855d56593b83b8f832f2abbf6'
ARCHIVED_TRACES = {True:'9135fd5205be533e7a7f4ca5986e4f3d7db431e8a564117d3979a0cfa69a9c70',
                   False:'e4f1813eb22472a0d691ea7f07f433c248babeda152253e79ea4a4a3dc605be5'}


RELEASED_TRACES = {True:'b50ae25756f2a62a79cf51924963551f0b453bb64009f3de042aceced0d94a69',
                   False:'71be43d065015915418a7babb994ed57dbff478d34d51541fc93247e52bde5cf'}


def processor():
    net = Net()
    c = Circuit('id4')
    c.lo,c.hi = net.pins[:2]
    c.nodes = net.nodes.copy()
    c.inputs = net.pins.copy()
    c.ports = {x:[x] for x in net.pins[2:]}
    c.pads = net.group.copy()
    c.outputs = [x for bus in c.pads.values() for x in bus]
    c.seeds = net.initial()
    c.state = {x:c.seeds[x] for x in c.ports}
    for p,d,g,s,w,_ in net.fets:
        c.mos(p,d,g,s,w)
    return c


def fingerprint(stream,count,width,peer=None):
    h = sha256()
    size = 8*width
    for i in range(count):
        x = stream.read(size)
        if len(x)!=size:raise AssertionError((i,len(x),size))
        if peer:
            y = peer.read(size)
            if x!=y:
                first = next((j//8 for j,(u,v) in enumerate(zip(x,y)) if u!=v),None)
                raise AssertionError((i,len(x),len(y),first))
        if byteorder=='big':
            x = array('d',x)
            x.byteswap()
        h.update(x)
    return h.hexdigest()


def replay(c):
    from .backend import stimulus
    from .network import ticks
    with TemporaryDirectory() as tmp,TemporaryFile() as feed:
        path = Path(tmp).resolve()/'probe.c'
        path.write_text('#define V7_CAPTURE 1\n'+source(c))
        exe = compile_c(None,tmp,path)
        feed.write(stimulus(c).encode())
        count = sum(ticks(t) for t,_,_ in c.samples)
        width = 3*len(c.nodes)+6
        for mode in ('matched','nominal'):
            feed.seek(0)
            with Popen([exe,'--'+mode,'--summary-only'],stdin=feed,stdout=PIPE,stderr=PIPE) as p:
                actual = fingerprint(p.stdout,count,width)
                if p.stdout.read(1):raise AssertionError((c.name,mode,'extra trace data'))
                if p.wait():raise AssertionError((c.name,mode,p.stderr.read()))
                yield mode,count*width,actual


def fixtures():
    import json
    from .audit import coverage
    from concurrent.futures import ThreadPoolExecutor
    refs = json.loads((ROOT/'sdk/catalog.json').read_bytes())['benches']
    def run_one(c):
        total = 0
        for mode,n,h in replay(c):
            if refs[c.name]['trace_sha256'][mode]!=h:raise AssertionError((c.name,mode,h))
            total += n
        return total
    with ThreadPoolExecutor(2) as pool:
        print(dict(fixtures=len(refs),doubles=sum(pool.map(run_one,coverage()))))


def compare(native,export,nodes,matched,rom,cycles):
    args = [str(cycles),str(int(matched))]
    count = TICKS*cycles+FETCH_TICK+1
    width = nodes*3+8
    with Popen([native,*args],stdin=PIPE,stdout=PIPE) as a,Popen([export,*args],stdin=PIPE,stdout=PIPE) as b:
        try:
            for p in a,b:
                p.stdin.write(rom)
                p.stdin.close()
            digest = fingerprint(a.stdout,count,width,b.stdout)
            for p in a,b:
                if p.stdout.read(1) or p.wait():
                    raise AssertionError(p.args)
        finally:
            for p in a,b:
                if p.poll() is None:
                    p.kill()
    return dict(matched=matched,ticks=count,doubles=count*width,sha256=digest,
                archived_match=digest==ARCHIVED_TRACES[matched])


def standalone(native,export,matched):
    rom = bytes.fromhex('97 A4 92 21 CC 94 BC')
    args = ['--rom','-','--cycles','7','--matched' if matched else '--nominal']
    a,b = (run([path,*args],input=rom,capture_output=True,check=True) for path in (native,export))
    if a.stdout!=b.stdout or a.stderr!=b.stderr or a.stdout.count(b'\n')!=7357:
        raise AssertionError((matched,len(a.stdout),len(b.stdout)))
    print(dict(standalone=True,matched=matched,csv_bytes=len(a.stdout),sha256=sha256(a.stdout).hexdigest()))


def verify(extended=False):
    c = processor()
    header,ids = layout(c,cpu=True)
    digest = sha256((ROOT/'circuits/id4.h').read_bytes()).hexdigest()
    print(dict(header=digest,archived_match=digest==ARCHIVED_HEADER))
    rom = bytes.fromhex('9F A4 91 11 C3 B3 D2 92 F0')
    with TemporaryDirectory() as a,TemporaryDirectory() as b:
        native = compile_c(None,a,'ledger/replay.c')
        export = compile_c(header,b,'ledger/replay.c')
        for matched in True,False:
            result = compare(native,export,len(ids),matched,rom,8)
            if result['sha256']!=RELEASED_TRACES[matched]:
                raise AssertionError(result)
            print(result)
        if extended:
            for matched,initial,n,expected in (
                (True,'93 A4 91 AC 9E',29,'d250512ada665254ba66c29a3b4dc01cce8a1a2f337eb87a7441e6b9118bdd26'),
                (False,'92 A4 91 AC 9D',37,'6bf166b0e0ae4edea52aafb2d3e64ab6c6fc38922ab3625bf09167c9efab2196')):
                rom = bytes.fromhex(initial+' 21 E3 11 F3 1B FB CE A2 CF F0')
                result = compare(native,export,len(ids),matched,rom,n)
                if result['sha256']!=expected:raise AssertionError(result)
                print(result)
        path = Path(b).resolve()/'standalone.c'
        path.write_text(source(c,cpu=True))
        native = compile_c(None,a,'cpu_mna.c')
        export = compile_c(None,b,path)
        for matched in True,False:
            standalone(native,export,matched)


if __name__=='__main__':
    extended = argv[1:]==['--fingerprints']
    verify(extended)
    if extended:fixtures()
