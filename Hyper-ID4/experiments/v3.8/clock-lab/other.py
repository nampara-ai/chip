from check import *
def evaluate(lib):
    folder=root/'experiments/v3.7'
    expected=list(map(json.loads,(folder/'results/domain_verify.jsonl').read_text().splitlines()))
    rng=random.Random(82294)
    details=[]
    for label in ['variants','domain','unseen']:
        for rec in json.loads((folder/(label+'.json')).read_text()):
            name=rec['name']
            row=dict(family=label,rom=name)
            details.append(row)
            raw=bytes.fromhex(rec['hex'])
            ok=lib.start(raw,len(raw))
            row['accepted']=bool(ok)
            if not ok:continue
            meta=(u*len(fields))()
            lib.construct(meta)
            info=dict(zip(fields,meta))
            row['parameters']=info
            require(lib.compare_scalar(13799,512)==1,'packed edge')
            stops=sorted(set(range(257))|{rng.randint(257,1000003) for _ in range(192)}|{1000003})
            a,_=run(lib,stops)
            ref=(State*len(stops))()
            require(lib.scalar(len(stops),(u*len(stops))(*stops),ref)==len(stops),name)
            require([s.fields() for s in ref]==[s[0] for s in a],name)
            row['scalar']=len(stops)
            row['scalar_sha']=digest([s.fields() for s in ref])
            long=[r for r in expected if r['name']==name]
            row['supplemental']=len(long)
            if long:
                got,_=run(lib,[r['cycles'] for r in long])
                for r,g in zip(long,got):
                    st=r['expected']
                    require(g[0]==(st['pc'],st['registers'],st['flags'],int(st['ram'],16)),name)
            print(label,name,info['width'],info['rank'],len(stops),len(long),flush=True)
            lib.dispose()
    (dst/'transfer.json').write_text(json.dumps(details,indent=2)+'\n')
    for lbl in ('variants','domain','unseen'):
        picked=[d for d in details if d['family']==lbl]
        print(lbl,len(picked),sum(d['accepted'] for d in picked),sum(d.get('scalar',0) for d in picked))
if __name__=='__main__':evaluate(load(compile_lib()))
