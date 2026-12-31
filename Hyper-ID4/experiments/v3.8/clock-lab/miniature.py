from collections import Counter
import json
def transform(v):
    z=v[:]
    b=1
    while b<len(z):
        for i in range(len(z)):
            if not i&b:
                z[i],z[i+b]=z[i]+z[i+b],z[i]-z[i+b]
        b*=2
    return z

def solve(A,x,L,pay):
    u=x
    space=[0]
    basis=[]
    while u not in space:
        basis.append(u)
        space.extend([z^u for z in space])
        for _ in range(L):u=A[u]
    coords={v:k for k,v in enumerate(space)}
    step=[coords[x]]
    while True:
        z=space[step[-1]]
        for _ in range(L):z=A[z]
        h=coords[z]
        if h in step:break
        step.append(h)
    prices=[]
    projected=basis[:]
    masks=[]
    for _ in range(L):
        masks.append([sum(((p&u).bit_count()&1)<<i for i,p in enumerate(projected)) for u in range(4)])
        projected=[A[z] for z in projected]
    for coeff in pay:
        hist=[0]*len(space)
        for line in masks:
            for u,c in enumerate(coeff):hist[line[u]]+=c
        v=transform(hist)
        assert all(k>0 and k%4==0 for k in v)
        prices.append([v[h]//4 for h in step])
    return len(basis),[space[i] for i in step],step.index(h),prices

def run():
    counts=Counter()
    functions=[[1+(bits>>i&1) for i in range(4)] for bits in range(16)]
    pay=[transform(f) for f in functions]
    rank=Counter()
    for matrix in range(512):
        A=[sum((((matrix>>(3*j))&x).bit_count()%2)<<j for j in range(3)) for x in range(8)]
        for x in range(8):
            for L in range(1,6):
                r,states,repeat,prices=solve(A,x,L,pay)
                rank[r]+=1
                word=x
                for i,v in enumerate(states):
                    assert word==v
                    obs=[]
                    for _ in range(L):
                        obs.append(word&3)
                        word=A[word]
                    for f,p in zip(functions,prices,strict=True):
                        assert p[i]==sum(f[a] for a in obs)
                    counts['block_prices']+=len(prices)
                assert word==states[repeat]
                counts['with_transient']+=int(repeat>0)
                counts['cases']+=len(prices)
    print(json.dumps(dict(counts=counts,span_rank=rank),sort_keys=True))
if __name__=='__main__':run()
