import json
from freeze import verify, HERE
from variants import apply

def classify(r):
    width=r['width']
    mode=r['family'].split('_')[0]
    if mode=='coupled':return "nonlinear"
    bits=2 if mode=='paired' else 1
    a=[]
    for i in range(width):
        x=1<<i
        a.append(x>>bits if i>=bits else r['feedback_mask']>>(bits-1-i))
    powers=[]
    for _ in range(width):
        powers.append(a)
        a=[apply(a,x) for x in a]
    def jump(t):
        x=r['initial']
        for j,b in enumerate(powers):
            if (t>>j)&1:x=apply(b,x)
        return x
    p=(1<<width)-1
    if jump(p)!=r['initial']:return "shorter"
    m=p
    k=2
    while k<=m//k:
        if m%k==0:
            if jump(p//k)==r['initial']:return "shorter"
            while not m%k:m//=k
        k+=1
    if m>1 and jump(p//m)==r['initial']:return "shorter"
    return "full"

if __name__=='__main__':
    verify()
    for row in json.loads((HERE/"unseen.json").read_text()):
        print(row['name'],row['family'],row['layout'],row['width'],classify(row))
