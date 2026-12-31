import json
import sys
from html import escape
from pathlib import Path
from statistics import median
from ledger import read, check
from freeze import HERE, verify
from race_cases import METHOD, CAPS, ROMS, COLD, rows

def time(n):
    if n<1000:return f"{n:.1f} ns"
    if n<1e6:return f"{n/1e3:.2f} µs"
    if n<1e9:return f"{n/1e6:.2f} ms"
    return f"{n/1e9:.3f} s"

def band(r):
    return f"{time(r['median'])}<small>{time(r['minimum'])} to {time(r['maximum'])}</small>"

def table(titles,lines):
    return '<div class="scroll"><table><thead><tr>'+''.join(f'<th scope="col">{s}</th>' for s in titles)+'</tr></thead><tbody>'+''.join(
        '<tr><th scope="row">'+str(row[0])+'</th>'+''.join('<td>'+str(v)+'</td>' for v in row[1:])+'</tr>' for row in lines)+'</tbody></table></div>'

def radios(key,choices,selected,panels):
    style=''.join(f'#{key}{i}:checked ~ .{key}{i}{{display:block}}' for i in range(len(choices)))
    buttons=''.join(f'<input type="radio" name="{key}" id="{key}{i}"'+(" checked" if i==selected else "")+f'><label for="{key}{i}">{label}</label>' for i,label in enumerate(choices))
    body=''.join(f'<div class="panel {key}{i}">{v}</div>' for i,v in enumerate(panels))
    return f'<style>{style}</style><div class="switch">{buttons}{body}</div>'

def build():
    d=HERE/'race_results'
    stats=json.loads((d/'summary.json').read_bytes())
    host=stats['host']
    check(host['commit']==verify()['commit'],'freeze')
    cal={(r['name'],r['cap']):r for r in rows(d/'calibration.jsonl.gz') if r['label']=='E37'}
    split={r['name']:r for r in read('split')}
    targets=[k for k in ROMS if k in COLD]
    check(set(split)==set(targets) and len(cal)==80,'coverage')
    for k,r in split.items():
        check(r['median_ns']==median(t['wall'] for t in r['observations'][1:]) and r['commit']==host['commit'],k)
    cold=stats['cold_ns']
    setup=stats['memory']['setup']
    def process(k,v):
        return time(cold[k][v]['process']['median'])
    def run(i,p):
        fixed=p['fixed_ns']
        avg=p['native_geomean']
        native=p['native_gcyc_s']
        query=p['query_ns']
        res='<h2>One billion clocks from reset</h2><p>Warm medians with observed ranges. Both versions received one identical request per trial. The v3.6 exact path executed ordinary code for these programs. v3.7 reused its index.</p>'
        res+=table(['Program','v3.6 exact','v3.7 exact','Median ratio'],[
            [k,band(fixed[k]['E36']),band(fixed[k]['E37']),f"{fixed[k]['E36']['median']/fixed[k]['E37']['median']:,.0f}×"] for k in targets])
        res+='<h3>What the first call costs</h3><p>Fresh process medians include launch, compilation, checks, execution and exit. Index construction is already inside the v3.7 process time. The final column estimates calls to recover startup against v3.6 exact at the same budget, assuming a persistent module.</p>'
        res+=table(['Program','v3.6 process','v3.7 process','Index build','Break-even'],[
            [k,process(k,'E36'),process(k,'E37'),time(cold[k]['E37']['build']['median']),p['estimated_matched_break_even'][k]['E36']] for k in targets])
        res+='<h3>One billion clocks in sixteen pieces</h3><p>A separate experiment on a loaded module uses 16 consecutive 62.5 million clock calls. Every credited return is priced directly. Each bar shows the median total time over eleven runs including binding overhead. This experiment appears unchanged in both views.</p>'
        scale=max(r['median_ns'] for r in split.values())
        for k in targets:
            n=split[k]['median_ns']
            res+=f'<div class="bar"><span>{k}</span><div><b style="width:{100*n/scale:.4f}%"></b></div><strong>{time(n)}</strong></div>'
        res+='<h2>Warm exact queries</h2><p>Choose a maximum budget. Each batch starts at that ceiling and samples 1,023 more budgets in its upper half. The table shows the median and range of eleven batch averages. The last column gives the smallest analytical debit across the batch. The 1K band keeps all three stream programs on ordinary execution.</p>'
        panels=[]
        for cap in CAPS:
            def result(k,v):
                return band(query[k][v][str(cap)]) if v in query[k] else 'Unmeasured'
            panels.append(table(['Program','v3.6','v3.7','Empty call','Minimum debit'],[
                [k+'<small>'+METHOD[k]+'</small>',result(k,'E36'),result(k,'E37'),time(query[k]['control'][str(cap)]['median']),f"{cal[k,cap]['minimum_credit']:,}"] for k in ROMS]))
        res+=radios(f'band{i}x',['1K','1M','1B','1T','2⁶⁴ − 1'],2,panels)
        res+='<h2>Native execution</h2><p>Billions of guest clocks per wall second, all skipping disabled. Six measured pairs per program, alternating order. Five billion clocks on lfsr32, one billion on each other program. The generated native modules matched byte for byte. The ratio is the median of paired ratios.</p>'
        res+=f'<div class="summary"><strong>{avg["3.6"]:.3f}</strong> v3.6 &nbsp; / &nbsp; <strong>{avg["3.7"]:.3f}</strong> v3.7<small>Geometric mean of sixteen medians · Gcyc/s</small></div>'
        res+=table(['Program','v3.6','v3.7','Ratio','Paired range'],[
            [k,f"{v['3.6']['median']:.3f}",f"{v['3.7']['median']:.3f}",f"{v['paired_ratio']['median']:.3f}",f"{v['paired_ratio']['minimum']:.3f} to {v['paired_ratio']['maximum']:.3f}"] for k,v in native.items()])
        return res
    s=HEAD
    s+=f'<header><div class="tag">HYPER-ID4 &nbsp; / &nbsp; v3.7 &nbsp; / &nbsp; EXECUTION STUDY</div><h1>Finding the right clock</h1><p>All 16 published programs produced the expected state with analytical credit at one billion clocks. Ripple32, Classify32 and Scan32 now use a variable-cost index. Its construction dominates a fresh request.</p></header>'
    s+='<main><div class="tag">MEASUREMENT PASS</div>'
    s+=radios('pass',['First run','Repeat'],0,[run(i,p) for i,p in enumerate(stats['passes'])])
    gap=read('spacing')
    def latency(name,series):
        data=[x['elapsed']/x['calls'] for x in gap if x['name']==name and x['kind']==series and x['run']]
        check(len(data)==11,'spacing')
        return time(median(data))
    s+='<h2>How much does call order matter?</h2><p>A follow-up study held the budget at one billion clocks. Each trial ran the v3.6 fallback, then two individual v3.7 queries, then a batch of 1,024 identical queries on the same loaded image. These are median costs per query over eleven trials, starting from reset each time.</p>'
    s+=table(['Program','After fallback','Next call','Batched'],[[k]+[latency(k,j) for j in ('first','next','repeated')] for k in targets])
    s+='<p>Spacing has a measurable effect. The experiment leaves cache state, processor scheduling and other causes entangled. The mixed-budget batch numbers above are useful for sustained requests. The paired single calls describe a different workload.</p>'
    s+='<h2>Inside the new evaluator</h2><p>From the ROM, the compiler finds a closed binary recurrence, proves its period and derives the cost of each path. A packed sweep builds clock checkpoints. The query locates its block, counts the remaining returns and reconstructs the latest conditional writes. Ordinary execution finishes the requested instruction.</p>'
    s+=table(['At one billion','Debited','Edge subset','Ordinary','History'],[
        [k,f"{x[1]:,}",f"{x[3]:,}",f"{10**9-x[1]:,}",x[-1]] for k in targets for x in [setup[k]['1000000000']['last']]])
    s+='<p>All figures are guest clocks except history, which counts backward inspections. Each loaded 32-bit stream image uses 8 MiB of index payload plus working tables. The initial sweep scales exponentially with the projected width.</p>'
    s+='<h2>Generalization after freeze</h2><p>Every state comparison passed across 186 programs in each of three builds. The groups below measure which programs received credit at 1,000,003 clocks. The supplemental set was commissioned after reviewing the blind set.</p>'
    experiments=read('regression-release')+read('fresh-release')+read('secondary-release')
    def results(name,rr):
        return [name,len(rr),sum(r['debit']>0 for r in rr),sum(r['debit']>0 and 'stream' in r['plans'].values() for r in rr)]
    s+=table(['Group','ROMs','Any plan','Stream'],[
        results(label,[r for r in experiments if r['suite'] in group]) for label,group in [
            ('Published',['known']),('Earlier fixtures',['blind','stride_roms','challenge']),('Blind',['unseen']),('Targeted',['variants']),('Full period',['domain'])]])
    s+='<p>The independent blind set yielded zero new stream plans. Its sole full-period linear core had a lagged price dependency. In the supplemental set the front end missed all six forward returns crossing address 255. Supplying their loop heads in a diagnostic enabled certification on all six. The standard results above retain the misses.</p>'
    s+=f'<footer><b>{escape(host["model"])}</b> · logical CPU {host["cpu"]} · one OpenMP thread · {escape(host["gcc"])}<br>Compiler freeze <code>{host["commit"]}</code><br>{len(stats["negative_controls"])} altered benchmark records rejected. The release archive contains the measurement logs, mathematical proof, reverse checker and replay instructions. The timings describe this host. Physical silicon equivalence remains untested.</footer></main></body></html>'
    return s

HEAD="""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hyper-ID4 v3.7 | Finding the right clock</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f4ee;color:#192e35;font:16px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,main{max-width:960px;margin:auto;padding:clamp(16px,4vw,44px)}header{padding-top:52px;padding-bottom:8px}
h1,h2,h3{font-weight:650;letter-spacing:-.035em;text-wrap:balance;line-height:1.1}h1{font-size:clamp(40px,6vw,72px);margin:18px 0}header p{font-size:clamp(18px,2.4vw,22px);max-width:760px}
h2{border-top:1px solid #bfcbc6;padding-top:22px;font-size:clamp(27px,3.6vw,36px);margin:36px 0 8px}h3{font-size:23px;margin:34px 0 8px}
p{max-width:76ch;color:#38515a;margin:12px 0 22px}.tag,footer{color:#156752;font:600 12px/1.55 ui-monospace,monospace;letter-spacing:.04em}
.switch{margin-top:12px}.panel{display:none}input{position:absolute;opacity:0;width:1px;height:1px}
label{display:inline-block;margin:0 5px 6px 0;border:1px solid #b9c8c2;border-radius:7px;padding:8px 15px;cursor:pointer;font-size:15px;font-weight:600}
input:focus-visible+label{outline:3px solid #f08f50}input:checked+label{background:#154c44;border-color:#154c44;color:white}
.scroll{overflow-x:auto;border-radius:9px;border:1px solid #d7ded7;margin:12px 0}table{width:100%;border-collapse:collapse;text-align:right;background:#fffefa;white-space:nowrap;font-size:15px}
th,td{padding:12px 14px;border-bottom:1px solid #e2e5dd}thead th{font-size:13px;background:#e5ebe5;color:#395650}
th:first-child{text-align:left;position:sticky;left:0;background:#eef1ec}tbody tr:hover td{background:#f1f6f0}small{display:block;color:#516368;font-size:12px}
.summary{padding:19px;background:#183e40;color:#ebf6ec;border-radius:10px}.summary strong{font-size:23px}.summary small{color:#afcfc3}
.bar{display:grid;grid-template-columns:88px 1fr 92px;gap:10px;align-items:center;margin:10px 0;font-size:14px}.bar div{background:#e0e6df;border-radius:3px}.bar b{display:block;background:#128268;height:16px;border-radius:3px}.bar strong{text-align:right}
footer{border-top:1px solid #becbc5;padding:20px 0;margin-top:34px;font-weight:400;overflow-wrap:anywhere}
@media(max-width:580px){th,td{padding:11px 9px;font-size:14px}label{padding:8px 12px}header{padding-top:28px}}
</style></head><body>"""

if __name__=="__main__":
    Path(sys.argv[1]).write_text(build(),encoding='utf-8')
