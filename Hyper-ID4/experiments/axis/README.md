# Axis

Axis is a research branch of Hyper-ID4 built on [frozen Lattice](https://github.com/nampara-ai/chip/commit/847b039bd1095e9055dce369f2311b3bdf41f245). It accepts the [Mosaic machine language](../mosaic/sdk/Machine.md) and maintains exact states at requested integer ticks. An external edit starts a fresh observation interval. The compiler works from the normalized rows, wires and snapshot. It has no workload registry, calibration answers or secret coordinate hints.

* [Coordinate search and proof](sdk/Coordinates.md) explains how row phases, invariant modules, overlapping predecessor sets and projected machines fit together.
* [Ordered calendar](sdk/Calendar.md) proves the separate compressed representation for two periodic streams on a small receiver.
* [Policy](sdk/Policy.md) describes pricing, resident profiles, resource limits and the optional avoided-work meter.
* [Protocol](Protocol.md), [correctness design](sdk/Campaign.md) and [timing design](sdk/Timing.md) define the release measurements.

## Getting started

Use Node 24, Python 3, GNU Make and GCC with C++17 on Linux. From this directory execute `make native` to build the inherited Strata and Cadence workers. No npm dependencies are needed. The example has three incoming streams. The compiler can separate their three digits from the affine remainder.

~~~js
const A=require("./web/axis.js");
const matrix=[[1,0,0,0,7],[0,5,0,0,3],[0,0,9,0,2],[0,0,0,3,1]];
const nodes=[{kind:"machine",width:4,rows:[{next:0,delay:1,emit:true,matrix}]}];
const wires=[151,163,179].map((every,digit)=>({
  from:0,to:0,event:"pulse",every,action:{op:"xor",digit,value:5}
}));
const p=A.compile({nodes,wires}),s=p.initial();
const f=p.feedback(s);
if(f.info().accepted){
  const checked=p.verifyFeedback(s,f.proof());
  const y=checked.advance(s,10n**30n);
  console.log(f.info().local,y.state);
}
const session=p.session({uses:8,meter:true});
console.log(session.advance(s,30000n),session.info());
~~~

`native` runs the event worker without skipping. `orbit` includes native return detection. `feedback` attempts explicit mathematical compilation, returning a runner with `info()`, `cost()`, `matches(snapshot)`, `advance(snapshot,dt,watch)` and `proof()`. An unsupported declaration or exhausted build produces a refusal and a null proof. A runner on a miss can delegate to the parent. Check acceptance and the actual returned route when measuring it. A parent may also exhaust its execution budget. A checked import requires the same program, guard conditions and limits. The claim uses JavaScript BigInts and supports structured cloning.

The feedback guard checks phase residues, controllers, ages and any required low entries. Explicit limits use positive integers at most 32,768 steps, 131,072 lifts, 4,000,000 space units, 48,000,000 work units and 262,144 tape entries. These are structural charges. Local metadata gives the coordinate stage count, module ranks at the first stage, actual reduced widths when available, and local solver information. A coordinate runner's `period` is a common timing period. Its skipped tick field is a conservative whole-period lower count. A compressed answer can have a zero skipped field. Use the native route for no-skip comparisons.

`make test` runs fixed mathematical, policy and mutation tests. `make legacy` rechecks the previous 48 primary programs and twelve transfer graphs. `make parent` replays the full Lattice release. Use `make frozen` for source verification and `make measure CPU=3` to repeat timing on an available CPU. Build outputs stay under Hyper-ID4/build. Release evidence and the final replay entry point are added after registration.
