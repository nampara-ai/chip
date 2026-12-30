from contextlib import ExitStack
from hashlib import sha256
from sys import byteorder,argv
from array import array
from pathlib import Path
from subprocess import Popen, PIPE, run
from tempfile import TemporaryDirectory,TemporaryFile
from tools.id4 import Net
from .network import Circuit,ticks
from .backend import ROOT,layout,compile_c,source,stimulus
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


def _capture(data,count,width,*commands):
    with ExitStack() as stack:
        jobs = []
        for cmd in commands:
            feed = stack.enter_context(TemporaryFile())
            feed.write(data)
            feed.seek(0)
            p = stack.enter_context(Popen(cmd,stdin=feed,stdout=PIPE,stderr=PIPE))
            stack.callback(p.kill)
            jobs.append(p)
        digest = fingerprint(jobs[0].stdout,count,width,*[p.stdout for p in jobs[1:]])
        for p in jobs:
            if p.stdout.read(1):raise AssertionError((p.args,'extra trace data'))
            if p.wait():raise AssertionError((p.args,p.stderr.read()))
        return digest


def replay(c):
    with TemporaryDirectory() as tmp:
        path = Path(tmp).resolve()/'probe.c'
        path.write_text('#define V7_CAPTURE 1\n'+source(c))
        exe,feed = compile_c(None,tmp,path),stimulus(c).encode()
        count,width = sum(ticks(t) for t,_,_ in c.samples),3*len(c.nodes)+6
        for mode in ('matched','nominal'):
            yield mode,count*width,_capture(feed,count,width,[exe,'--'+mode,'--summary-only'])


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
    count,width = TICKS*cycles+FETCH_TICK+1,nodes*3+8
    digest = _capture(rom,count,width,[native,*args],[export,*args])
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
    cases = [(m,'9F A4 91 11 C3 B3 D2 92 F0',8,h) for m,h in RELEASED_TRACES.items()]
    if extended:
        cases.extend(((True,'93 A4 91 AC 9E 21 E3 11 F3 1B FB CE A2 CF F0',29,'d250512ada665254ba66c29a3b4dc01cce8a1a2f337eb87a7441e6b9118bdd26'),
                      (False,'92 A4 91 AC 9D 21 E3 11 F3 1B FB CE A2 CF F0',37,'6bf166b0e0ae4edea52aafb2d3e64ab6c6fc38922ab3625bf09167c9efab2196')))
    with TemporaryDirectory() as a,TemporaryDirectory() as b:
        native = compile_c(None,a,'ledger/replay.c')
        export = compile_c(header,b,'ledger/replay.c')
        for matched,rom,n,expected in cases:
            result = compare(native,export,len(ids),matched,bytes.fromhex(rom),n)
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
