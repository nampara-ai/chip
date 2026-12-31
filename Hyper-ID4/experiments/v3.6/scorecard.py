import json
from transfer import analyze
from html import escape
from pathlib import Path
from statistics import median,geometric_mean
import sys
from review import replay,load,EXACT,COLD,ROMS,LABELS,CAPS,METHOD
from coverage import ledger


def duration(ns):
    if ns<1000:
        return f"{ns:.1f} ns"
    if ns<1e6:
        return f"{ns/1000:.2f} µs"
    return f"{ns/1e6:.2f} ms"


def size(v):
    if v<1024:
        return f"{v} B"
    if v<1048576:
        return f"{v/1024:.1f} KiB"
    return f"{v/1048576:.2f} MiB"


def build(root):
    data=load(root)
    native,exact,fallback,cold,modules=replay(data)
    confirm=replay(load(root/"confirm"))
    blind={r["name"]:r for r in analyze(json.loads((root/"transfer.json").read_text()),False)}
    tests=ledger(root)
    cpu=escape(data["host"]["model"])
    lead=geometric_mean(median(native[k,"3.6"]) for k in ROMS)
    pieces=["""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hyper-ID4 v3.6 | Validation record</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#17252c;background:#f4f3ed;font:16px/1.52 system-ui,sans-serif}
main,header>div{max-width:1096px;margin:auto;padding:34px clamp(18px,5vw,62px)}
header{background:#12292d;color:#f3f5ef;border-top:7px solid #e8a858}
header>div{padding-top:46px;padding-bottom:46px}
h1{font:650 clamp(40px,8vw,78px)/1 system-ui,sans-serif;letter-spacing:-.06em;margin:24px 0}
h1 span{color:#8cdec5}p{max-width:80ch;margin:14px 0}header p{color:#d7e2e1;font-size:18px}
nav{display:flex;gap:22px;flex-wrap:wrap;margin:28px 0 0}a{color:inherit;text-underline-offset:5px}
small,.kicker,code{font:600 12px/1.45 ui-monospace,monospace}.kicker{letter-spacing:.11em;text-transform:uppercase;color:#116354}header .kicker{color:#eec996}
h2{font-size:clamp(24px,4vw,36px);line-height:1.11;letter-spacing:-.04em;margin:10px 0 18px}
h3{margin:24px 0 8px}section{border-bottom:1px solid #bfc7bf;padding:30px 0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(188px,1fr));gap:14px;margin:20px 0}
.stat{display:flex;flex-direction:column;border-top:2px solid #257467;padding:12px 0}
b{font-size:32px;font-weight:630;letter-spacing:-.04em}.stat span{color:#405654;font-size:14px}
.scroller{overflow-x:auto;margin:20px 0}table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
td,th{border-bottom:1px solid #d9dcd4;padding:10px 9px;text-align:right}
th{font-weight:600;color:#43534d}tr td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:#f4f3ed}
tr td:first-child{font-family:ui-monospace,monospace;font-size:13px;font-weight:bold}
td.good{color:#075c4e;font-weight:700}tr:hover td{background:#e6eee6}
ul{padding-left:20px}li{margin:9px 0}
.track{width:100%;min-width:90px;background:#dadecf;height:9px}.bar{background:#197565;height:100%}
.accent{color:#8f4e13}.fine{font-size:14px;color:#4c615f}.box{border-left:4px solid #cc8339;padding:1px 20px;background:#fff9ef;margin:18px 0}
summary{cursor:pointer;color:#105b51;font-weight:620}details{margin:18px 0}
.pick>input{position:absolute;opacity:0}.pick>label{display:inline-block;cursor:pointer;font-weight:600;font-size:14px;border:1px solid #93ada3;padding:10px 14px;border-radius:4px;margin:5px 2px 0 0}
.pick>input:checked+label{color:white;background:#115b53}.pick>input:focus-visible+label{outline:3px solid #bc7822}
.panel{display:none}
"""]
    put=pieces.append
    for i in range(len(CAPS)):
        put(f'#p{i}:checked~.pane{i}'+'{display:block}')
    put("""@media print{header{background:white;color:#12292d}nav,.pick>label{display:none}
header p,header .kicker,h1 span{color:#173d37}body{background:white;font-size:11pt}.scroller{overflow:visible}table{font-size:9pt}section,.panel,table,details{break-inside:avoid}.panel{display:block}}
</style></head><body><header><div><div class="kicker">Virtual processor study &nbsp; / &nbsp; compiler 12c99b8</div>
<h1>Hyper-ID4 <span>v3.6</span></h1>
<p>What survives an arbitrary stop? A weighted compiler, a frozen native control and 108 unseen programs.</p>
<nav><a href="#exact">Exact queries</a><a href="#native">Native execution</a><a href="#blind">Blind test</a><a href="#limits">Limits</a></nav>
</div></header><main>""")
    stats=[("13 / 13","Proposed targets with exact credit"),("34 / 48","Independent holdout hits"),("16 / 16","Identical native code modules"),(f"{lead:.2f}","Native Gcycles/s, geometric mean")]
    put('<div class="stats">' + ''.join(f'<div class="stat"><b>{a}</b><span>{b}</span></div>' for a,b in stats)+'</div>')
    put(f'<p class="fine">{cpu} · GCC {escape(data["host"]["gcc"].split()[-1])} · CPU {data["host"]["cpu"]} · one thread · Linux x86-64</p>')
    put("""<section id="exact"><div class="kicker">01 &nbsp; / &nbsp; Exact evaluation</div>
<h2>Time to answer one state query</h2>
<p>Choose an upper clock budget. Each batch contains that stop and 1,023 seeded draws from its upper half. Times include initialization, the compiled call and residual execution. Each value is the median of eleven batch averages per query.</p>
<div class="pick">""")
    caps=["1,000","1 million","1 billion","1 trillion","2⁶⁴ − 1"]
    for i,label in enumerate(caps):
        put(f'<input type="radio" name="budget" id="p{i}" {"checked" if i==4 else ""}><label for="p{i}">{label}</label>')
    for i,cap in enumerate(CAPS):
        put(f'<div class="panel pane{i}"><h3>Upper budget of {cap:,} clocks</h3>')
        put('<div class="scroller"><table><thead><tr><th>ROM</th><th>Method</th><th>v3.5</th><th>v3.6</th><th>v3.6 batch range</th><th>Prior / current</th></tr></thead><tbody>')
        for k in sorted(EXACT,key=lambda k:median(exact[k,cap,"E36"])):
            cur=exact[k,cap,"E36"]
            t=median(cur)
            prior=exact.get((k,cap,"E35"))
            baseline,factor=(duration(median(prior)),f"{median(prior)/t:.2f}×") if prior else ("fallback","")
            put(f'<tr><td>{k}</td><td>{METHOD[k]}</td><td>{baseline}</td><td class="good">{duration(t)}</td><td>{duration(min(cur))} – {duration(max(cur))}</td><td>{factor}</td></tr>')
        floor=median(t for (k,c,v),ts in exact.items() if c==cap and v=="control" for t in ts)
        put(f'</tbody></table></div><p class="fine">Matched control median {duration(floor)}. All times are gross. The range spans eleven batch averages. Ratios compare the same budgets where both releases used an exact solver.</p></div>')
    put('</div><div class="box"><p><strong>Setup matters.</strong> The stride solver summarizes modular accumulation in an index of about 16 MiB for hist32. An individual query may still process thousands of weighted boundary updates. The following figures separate that work from direct execution.</p></div>')
    put('<details><summary>Independent timing repeat on the same modules</summary><div class="scroller"><table><tr><th>ROM</th><th>First native</th><th>Repeat native</th><th>First exact</th><th>Repeat exact</th></tr>')
    for k in ROMS:
        t=[duration(median(e[k,CAPS[-1],"E36"])) if k in EXACT else "fallback" for e in (exact,confirm[1])]
        put(f'<tr><td>{k}</td><td>{median(native[k,"3.6"]):.3f}</td><td>{median(confirm[0][k,"3.6"]):.3f}</td><td>{t[0]}</td><td>{t[1]}</td></tr>')
    put('</table></div><p class="fine">Native medians in billions of guest clocks per second. Exact latency uses the largest budget band. The repeat uses a fresh process with identical compiled modules and query streams.</p></details>')
    put('<details><summary>Cold compilation, memory and residual clocks</summary><div class="scroller"><table><tr><th>ROM</th><th>Compile + load</th><th>Process</th><th>Module BSS</th><th>Edge updates</th><th>Edge clocks</th><th>Direct clocks</th></tr>')
    for k in EXACT:
        cm,pm=map(median,zip(*cold[k,"exact"]))
        mod=modules[k,"E36"]
        a=mod["cli"]
        put(f'<tr><td>{k}</td><td>{cm:.1f} ms</td><td>{pm:.1f} ms</td><td>{size(mod["bss"])}</td><td>{a["l4_edge_rounds"]:,}</td><td>{a["l4_edge_cycles"]:,}</td><td>{a["l4_jit_cycles"]}</td></tr>')
    put('</table></div><p class="fine">Median of three fresh processes. BSS measures zero-initialized module storage. Counts use the fixed native budget below. Edge clocks are a subset of mathematical credit. Remaining direct clocks include setup and suffix replay.</p></details>')
    put('<p>At one billion clocks, the three ordinary fallback queries took '+', '.join(f'{median(fallback[k]):.2f} ms for {k}' for k in COLD)+'.</p></section>')
    put("""<section id="native"><div class="kicker">02 &nbsp; / &nbsp; No skipping</div>
<h2>Native execution rate</h2>
<p>Billions of guest instructions per wall second. Five billion clocks for lfsr32 and one billion for every other image. Each pair ran once to warm up, then six times in alternating order. Both versions produced byte-identical generated C, machine code and loaded-file images in this build.</p>
<div class="scroller"><table><tr><th>ROM</th><th>v3.5</th><th>v3.6</th><th>Relative length</th><th>v3.6 min – max</th><th>Paired ratio</th></tr>""")
    peak=max(median(native[k,"3.6"]) for k in ROMS)
    for k in sorted(ROMS,key=lambda k:-median(native[k,"3.6"])):
        a,b=(native[k,v] for v in LABELS)
        ratio=median(y/x for x,y in zip(a,b))
        put(f'<tr><td>{k}</td><td>{median(a):.2f}</td><td class="good">{median(b):.2f}</td><td><div class="track"><div class="bar" style="width:{100*median(b)/peak:.3f}%"></div></div></td><td>{min(b):.2f} – {max(b):.2f}</td><td>{ratio:.3f}×</td></tr>')
    put('</table></div><p class="fine">Bar lengths scale linearly with v3.6 medians. Small paired differences measure timing variation in equivalent code. All native samples had zero skipped guest clocks. The guest rate describes this host and workload.</p></section>')
    put('<section id="blind"><div class="kicker">03 &nbsp; / &nbsp; Generalization</div><h2>What transferred after freeze?</h2><p>An independent author received the ISA and a fresh seed. The other two sets were written with knowledge of the implementation. Every image stayed in its original group.</p>')
    for suite,title in [("blind","Independent"),("challenge","Dependency and layout"),("stride_roms","Modular stride")]:
        group=[r for r in tests.values() if r["suite"]==suite]
        hits=sum(bool(r["debit"]) for r in group)
        put(f'<h3>{title} &nbsp; {hits} / {len(group)}</h3><div class="track"><div class="bar" style="width:{hits*100/len(group):.4f}%"></div></div>')
    put('<p class="fine">All credited programs covered at least 99% of a 1,000,003-clock reset query. The fraction measures coverage. The programs share constructions and offer no statistical estimate for an arbitrary ROM.</p>')
    put('<p class="fine">The expanded table includes a separate exploratory timing experiment after recognition was known. Five measured stops span 10,000,000 ± 7 clocks. Fast query groups batch 250 calls. Ordinary fallbacks and native samples use one call. Credit columns refer to the original coverage test.</p>')
    put('<details><summary>Each independent program and its certified plans</summary><div class="scroller"><table><tr><th>Image</th><th>Family</th><th>Plans</th><th>Exact clocks</th><th>Direct clocks</th><th>Native Gcycles/s</th><th>Exact latency</th></tr>')
    for r in tests.values():
        if r["suite"]!="blind":
            continue
        u=blind[r["name"]]
        put(f'<tr><td>{escape(r["name"])}</td><td>{escape(r["family"])}</td><td>{escape(", ".join(r["plans"].values()) or "ordinary")}</td><td>{r["debit"]:,}</td><td>{1000003-r["debit"]:,}</td><td>{u["native_gcps"]:.2f}</td><td>{duration(u["exact_ns"])}</td></tr>')
    put('</table></div></details><p>Five misses admit an existing certificate when inspected directly. Three involve planner priority and two involve straight-line loop discovery. Nine exceed the controller’s sixteen-bit capacity. The reported score uses the frozen dispatcher.</p></section>')
    put("""<section id="limits"><div class="kicker">04 &nbsp; / &nbsp; Evidence</div><h2>What the checks establish</h2>
<ul><li>PC, four registers, four flags and sixteen RAM digits at instruction boundaries. External events require a stop at the interaction time.</li>
<li>20 billion frozen scalar clocks on sixteen published images. All native and exact endpoints agreed.</li>
<li>124 images in each of three builds. Each pass compared 3,055,112 endpoints and 3,055,112 partitions. Address and undefined behavior sanitizers covered host and generated code in the third pass. Leak tracing was unavailable.</li>
<li>Mathematical proofs apply under each certificate’s conditions. Finite comparisons test the implementation. Circuit traces cover short digital transitions of the modeled device.</li></ul>
<p class="fine">Source, proof documents, timing records, oracles and reproduction commands accompany this record in the v3.6 distribution. Frozen compiler 12c99b8f0175e0f952f0aa47f86c7fda44f9a1da.</p>
</section></main></body></html>""")
    return "".join(pieces)


if __name__=="__main__":
    Path(sys.argv[2]).write_text(build(Path(sys.argv[1])))
