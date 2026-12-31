# Quotient SDK

[Start here](README.md) · [Exactness proof](Proof.md) · [Board, state and wiring reference](../context/API.md) · [Working lab](app/Quotient.html)

## A four-stage program

Run the example with Node 24 in this directory. Every stage adds R1 to its own digit and forwards a carry. A store to digit three with an odd low digit adds the stored value plus one to digit zero on that tick.

```js
const {compile}=require("./web/quotient.js");
const rom=[];
for(let i=0;i<4;i++){
  rom.push(0xb0+i,0x11,0xc0+i,i===3?0:0xe5,i?0xf8:0xfc,0,0,0);
}
const devices=[{rom,watches:[{op:[255,0xc3],ram:[[0,1,1]]}],publish:0n}];
const wires=[{source:0,target:0,trigger:1n,mode:"add",digit:0,
  field:"ram",index:3,scale:1,bias:1}];
const s=[{pc:0,regs:0x50,flags:0,ram:Array(16).fill(15)}];
const p=compile(devices,wires,"quotient");
const c=p.certificate(s);
const r=p.runBig(s,10n**70n+2n);
console.log(c.peak,c.rows,r.states[0].pc,r.work.partial);
```

Expect `125n 80 2 2n`. Each forwarding stage can leave five residues. The final stage accepts 125 earlier vectors. It tests one bit for each of sixteen local inputs and has 32 leaves. The three earlier stages contribute sixteen leaves each. At the requested clock the PC is two and the current round has consumed two clocks.

## Plan and query

Import `compile` and `Refusal` from [web/quotient.js](web/quotient.js). The function `compile(devices,wires,policy="auto",options={})` snapshots the board. Supply a fresh plan after changing the ROM, predicates or wiring. For Quotient supply one device, its watches and public mask, and at most 512 self-directed wires. Use full dense arrays and ordinary numeric nibbles. The state is a one-element array with byte pc, sixteen-bit regs packing R0 through R3 from low to high, four-bit flags and sixteen RAM digits. The diagram operates on the digital machine with simultaneous deliveries after each instruction.

| Policy | Execution |
| --- | --- |
| quotient | Force the new path. A failed proof or exhausted index throws Refusal. |
| compiled | Try Quotient and delegate on refusal to Context's automatic policy. |
| auto | Use the inherited price model for ordinary calls. Dense evaluation can handle short requests. A proven one-vector program can take the earlier rank decoder. Wide calls bypass price prediction. |
| context, rank, dense, feedback | Delegate directly to the corresponding parent engine. |

The optional `uses` field is an expected ordinary request count, a safe nonnegative integer with zero for unknown. The model inherited its training from Context. Record actual routing with `work.mode`. A price estimate has no role in the proof. Fallback can also refuse a request outside its supported range.

| Method | Argument |
| --- | --- |
| run(states, t) | Integer clock budget from zero through 2^48 |
| measure(states, n) | Integer positive-return count from zero through 2^40 |
| runBig(states, t) | Nonnegative BigInt clock budget |
| measureBig(states, n) | Nonnegative BigInt positive-return count |

A round is the first positive return to the certified entry residue. Each request starts at its supplied states. A public watch stops the run after delivery even on an exact deadline. Use the returned states to resume with a fresh query. On Quotient, answers contain states, elapsed clocks, hits as BigInt masks, per-wire counts and work. Wide calls use BigInt for elapsed, counts, rounds, partial, steps, folded and skips. Ordinary calls use Number for these. In work, steps counts scalar ticks and folded counts summarized ticks. Their sum equals elapsed. Skips counts complete indexed laps applied by multiplication. Partial counts clocks after the last complete return. Built counts new interval extensions during this call. Intervals reports accumulated extensions. Comparisons and probes separately count index search and final independent clock inversion. The limits on those searches exclude proof and index construction.

## Inspect a proof

Use `p.certificate(s)` for a structural proof or `p.diagram(s)` for a copy with executable actions. Both calls can populate the proof cache. A structural certificate suffices for individual rows. A distant query may require additional index space.

* Stage metadata gives the owner digit, entry PC, per-digit domain masks and the product of earlier domain sizes. Peak is the largest such product over stages. The product can include unreachable combinations when earlier digits correlate.
* In `diagram.actions[i]`, use the incoming owner value to index roots. A negative value k selects decision number −1−k. Follow the child indexed by the original RAM value at the decision's test address. A null edge is outside the proved domain. A nonnegative value indexes leaves.
* Each leaf has the owner output next, continuation bit more, cost, PC delta, R0 output reg, flag keep mask and assigned flags, counts, publication indicator hit and earlier-cell maps. Read the maps on the original incoming vector. The updated flags equal the old flags AND keep, OR the assigned flags. A hit requires scalar execution to the actual publishing instruction.
* `p.info()` reports the last active specialization and its current index. A cycle reports a repeated complete state at interaction boundaries. A shorter fundamental period may exist. Each of two cached PC and R1 through R3 specializations retains one trajectory. Changing the starting state can replace it. Tables and index occupy separate storage.

The resource limits are 4,096 row occurrences, 4,096 decisions, 524,288 row-wire pairs, 256 clocks per return, 4,096 interval extensions and 1,048,576 extension-wire pairs. Use a forced policy when measuring coverage. See the [proof](Proof.md) for all structural hypotheses and the [timings](bench/README.md) for edit costs.
