from driver import *

def evaluate(lib,o,name,code):
    budget=10**9
    meta=json.loads((HERE/'clock-lab/records/eight'/f'{name}.json').read_bytes())['parameters']
    d=meta['width']//2
    length=(1<<d)+1
    points=((1<<d)-1)*(1<<max(0,d-13))
    score=points*(8*d+48)+length*(2*d+4*meta['characters'])
    unit=meta['lap']//P
    per=(budget-meta['setup'])//unit
    expected=(score+per-1)//per
    require(2<expected<32,name,expected)
    answer=o.check(name,budget)[0]
    rows=[]
    for mode in ('learn','forecast','maximum'):
        lib.prepare(code,len(code),1)
        lib.hint(0,0)
        lib.hint(LIMIT,1)
        short=4096+meta['setup']
        state,m,_,_=sample(lib,[short])
        require(m[6:]==[0,0,0] and state[0]==o.check(name,short)[0],'short',name,m)
        lib.hint(dict(learn=1,forecast=expected-1,maximum=LIMIT)[mode],1)
        until=dict(learn=expected,forecast=2,maximum=1)[mode]
        for j in range(1,until+1):
            states,m,_,_=sample(lib,[budget])
            require(states[0]==answer and m[8]==(2 if j==until else 0),'demand',name,mode,j,until,m)
            require((m[:2]==m[2:4])==(j<until),'edge accounting')
        require(m[6]==8388544,'bytes')
        lib.hint(1,1)
        after,md,_,_=sample(lib,[budget]*3)
        require(after==[answer]*3 and md==m,'reuse')
        rows.append(dict(mode=mode,first_index=until,edge=m[2],skipped=m[1]))
        lib.drop()
    return dict(program=name,mean_floor=unit,estimate=score,per_query=per,observations=rows)

if __name__=='__main__':
    o=Oracle(sys.argv[1])
    lib=library()
    for name,raw in published().items():
        print(json.dumps(evaluate(lib,o,name,raw)),flush=True)
