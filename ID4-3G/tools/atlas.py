import inspect
import json
import re
import sys
from traceback import walk_stack
from itertools import takewhile
from collections import Counter
from hashlib import sha256
from pathlib import Path
from ledger import kit,ticks,stimulus
from ledger.catalog import unique
from ledger.audit import coverage
from ledger.backend import ROOT,emit
from tools.id4 import Net

SDK = ROOT/'sdk'
INDEX = SDK/'catalog.json'
BOOK = SDK/'Parts.md'
CIRCUIT = ROOT/'circuits/id4.h'


def bench(c):
    evidence = [emit(c),stimulus(c),[values for _,_,values in c.samples]]
    return dict(inputs={k:len(v) for k,v in c.ports.items()},outputs={k:len(v) for k,v in c.pads.items()},
                nodes=len(c.nodes),mosfets=len(c.fets),frames=len(c.samples),
                ticks=sum(ticks(t) for t,_,_ in c.samples),
                fingerprint=sha256(json.dumps(evidence,default=str).encode()).hexdigest())


class CircuitMap(Net):
    def __init__(self):
        self.paths = []
        super().__init__()

    def m(self,*args,**kw):
        super().m(*args,**kw)
        stack = walk_stack(inspect.currentframe().f_back)
        calls = takewhile(lambda x:x[0].f_code.co_name!='__init__',stack)
        self.paths.append([[c,n] for f,n in calls if not (c:=f.f_code.co_name).startswith('<')][::-1])


def trace():
    net = CircuitMap()
    header,ids,_ = net.layout()
    if CIRCUIT.read_bytes()!=header.encode():raise ValueError('Regenerate circuits/id4.h with python3 -B -m tools.id4')
    rows = enumerate(header.splitlines(),1)
    macros,models,index = {},{},0
    bank = None
    for line,row in rows:
        if row.startswith('#define V7_BANK '):bank = int(row.split()[-1])
        if row.endswith(' net[]={'):break
        if row.startswith('#define V7_C') and '(' in row:
            _,key,body = row.split()
            name,params = key[:-1].split('(')
            macros[name] = line,body,params
    for line,row in rows:
        if row=='};':break
        name,sep,args = row.rstrip(',').partition('(')
        origin,body,params = macros.get(name,(line,name,''))
        if sep:
            ports = dict(zip(params.split(','),args[:-1].split(','),strict=True))
            body = re.sub(r'[a-z]\d*',lambda m:ports[m[0]],body)
        for offset,entry in enumerate(body.split('},{')):
            p,d,g,s,w,unit = net.fets[index]
            raw = list(map(int,entry.strip('{}').split(',')))
            if bank is not None:
                t,d0,g0,u = raw
                raw = [u//2,d0,g0,ids['VSS']+u%2] if t==3 else [bank+t,d0,g0,u]
            if raw!=[models.setdefault((p,w),len(models)),ids[d],ids[g],ids[s]]:raise ValueError((index,raw))
            yield dict(id=f'M{index:04}',unit=unit,path=net.paths[index],channel='n' if p==1 else 'p',drive=w,
                       drain=d,gate=g,source=s,bulk='VSS' if p==1 else 'VDD',record=raw,
                       line=line,macro=name if sep else None,definition=origin,offset=offset)
            index += 1
    if index!=len(net.fets):raise ValueError(index)


def build(data):
    from tools.sdk import inventory
    parts = data['parts']
    contract = ''.join(f"{k} {p.family} {p.bench} {p.build.__module__}.{p.build.__qualname__} {inspect.signature(p.build)}\n"
                       for k,p in kit.items())
    if sha256(contract.encode()).hexdigest()!='123e30b5b1f7756561bcc38d9c7b12109afb05c07949ce174397b44f97d1f9c1':
        raise ValueError('ID4-3G public contract changed')
    benches = {c.name:bench(c) for c in coverage()}
    reference = {name:data['benches'][name]['trace_sha256'] for name in benches}
    if sha256(json.dumps(reference,sort_keys=True).encode()).hexdigest()!='94f2c77d23643264c56c3a0dcfbac729a9dc6068104e50528e3a5ff4e860972e':
        raise ValueError('ID4-3G fixture references changed')
    for name,values in benches.items():values['trace_sha256'] = reference[name]
    devices = Counter(d['unit'] for d in trace())
    hashes = {p:sha256((ROOT/p).read_bytes()).hexdigest() for p in inventory()
              if p not in ('sdk/catalog.json','sdk/Parts.md')}
    entries = {}
    page = ['# ID4-3G component catalog','','[Field guide](README.md) · [Machine index](catalog.json)','',
            'Pass the circuit as the first argument to each builder. Counts describe the complete test fixture.','',
            'Read `!`, `&`, `|`, `^` as NOT, AND, OR and XOR. Use `**` for powers. In `mux(s,a,b)`, s = 1 selects b. '
            "Bit zero has the lowest weight. `q'` is the next state. High impedance means the output path is open.",'']
    families = dict.fromkeys(p.family for p in kit.values())
    page.extend([' · '.join(f'[{f.upper()}](#{f})' for f in families),''])
    for family in families:
        page.extend(['## '+family.upper(),''])
        for key,p in kit.items():
            if p.family!=family:continue
            item = {k:parts[key][k] for k in ('purpose','law','note')}
            if not all(isinstance(x,str) and x.strip() for x in item.values()):raise ValueError(key)
            path = Path(inspect.getfile(p.build)).resolve().relative_to(ROOT).as_posix()
            lines,start = inspect.getsourcelines(p.build)
            sig = str(inspect.signature(p.build))
            target = f'{path}#L{start}-L{start+len(lines)-1}'
            entries[key] = dict(family=family,**item,builder=p.build.__module__+'.'+p.build.__qualname__,
                                signature=sig,source=target,bench=p.bench)
            b = benches[p.bench]
            signature = sig.replace('(self,','(c,')
            page.extend([f'### {key}','',item['purpose'].replace('*',r'\*'),'',f"`kit['{key}']{signature}`",'',
                         '`'+item['law']+'`','',item['note'].replace('*',r'\*'),'',
                         f"[{p.build.__qualname__}](../{target}) · `{p.bench}` · {b['mosfets']} MOSFETs · {b['ticks']:,} ticks",'',
                         f"`python3 -B -m ledger check {key}`",''])
    info = dict(schema='id4.sdk/1',guide='sdk/README.md',parts=entries,benches=benches,
                devices=devices,source_sha256=hashes)
    return {INDEX:json.dumps(info,ensure_ascii=False,indent=2)+'\n',BOOK:'\n'.join(page)}


def main(args,*,quiet=False):
    data = json.loads(INDEX.read_bytes(),object_pairs_hook=unique)
    if args and args!=['--refresh']:
        key = args[0]
        if len(args)==2 and key=='--net':
            pins = ('drain','gate','source','bulk')
            devices = [r for r in trace() if any(r[k]==args[1] for k in pins)]
        elif len(args)!=1:raise SystemExit('Expected a part, device, --devices or --net NAME')
        elif key in data['parts']:
            item = data['parts'][key]
            print(json.dumps(dict(id=key,**item,fixture=data['benches'][item['bench']]),indent=2))
            return
        else:devices = [r for r in trace() if key in ('--devices',r['id'])]
        if not devices:raise SystemExit('Unknown part or device')
        for row in devices:print(json.dumps(row))
        return
    for path,text in build(data).items():
        if args:path.write_bytes(text.encode())
        elif path.read_bytes()!=text.encode():raise SystemExit(f'Stale {path.name}, run make sdk-refresh')
    if not quiet:print(f'{len(kit)} parts checked')


if __name__=='__main__':main(sys.argv[1:])
