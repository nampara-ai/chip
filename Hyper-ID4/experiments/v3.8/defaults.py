from driver import *
from collections import Counter

def compare(base):
    require(subprocess.check_output(["git","-C",base,"rev-parse","HEAD^{tree}"],text=True).strip()=="00982d9b34493de173fcd6ff661df7758dd25091","control")
    require(not subprocess.check_output(["git","-C",base,"status","--porcelain","--","layer4","include"]),"dirty control")
    subprocess.run(["sha256sum","--quiet","-c",HERE/"FROZEN.sha256"],cwd=ROOT,check=True)
    rows=json.loads((HERE/"blind/results/cases.json").read_bytes())
    require(len(rows)==48,"slots")
    libs=[library(base),library()]
    for case in rows:
        result=dict(name=case["name"],family=case["family"],layout=case["layout"])
        if "failure" in case:
            result["failure"]=case["failure"]
        else:
            raw=bytes.fromhex(case["hex"])
            n,*state=case["basic"][-1]
            require(n==1000000007,"budget")
            for v,lib in zip([37,38],libs):
                lib.prepare(raw,len(raw),1)
                found,m,_,_=sample(lib,[n])
                require(found==[tuple(state)] and m[2]<=m[0]<=m[1]<=n and m[3]<=m[1] and m[4]<=n,(case["name"],v,found,state,m))
                method="jump" if m[0]>m[2] else "direct" if m[0] else "native"
                result[str(v)]=dict(method=method,kind=m[8],rounds=m[0],cycles=m[1],edges=m[2],edge_cycles=m[3],bytes=m[6])
                lib.drop()
        print(json.dumps(result),flush=True)

if __name__=="__main__":
    if len(sys.argv)==2:compare(Path(sys.argv[1]).resolve())
    else:
        rows=list(map(json.loads,(HERE/"results/defaults.jsonl").read_text().splitlines()))
        require(len({r["name"] for r in rows})==len(rows)==48,"incomplete")
        for v in ("37","38"):
            print(v,Counter(r[v]["method"] for r in rows),Counter(r[v]["kind"] for r in rows))
