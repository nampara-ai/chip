import json,subprocess,tempfile
from pathlib import Path

here=Path(__file__).resolve().parent
cases=json.loads((here/'blind/results/cases.json').read_bytes())
assert len(cases)==48
fields='pc live_bits within_controller_limit return_graph linear_model projected_width full component period tail factors block_length count rank'.split()
with tempfile.TemporaryDirectory() as tmp:
    target=Path(tmp)/'inspect'
    subprocess.run(['gcc','-std=c17','-Wall','-Wextra','-Wpedantic','-Werror','-O2','-I.',here/'inspect.c','-o',target,'-ldl'],cwd=here.parents[1],check=True)
    data=''.join(f"{c['head']} {c['hex']}\n" for c in cases)
    rows=subprocess.check_output([target],input=data,text=True).splitlines()
    for c,r in zip(cases,rows,strict=True):
        facts=dict(zip(fields,map(int,r.split()),strict=True))
        assert facts['pc']==c['head']
        print(json.dumps(dict(name=c['name'],**facts)))
