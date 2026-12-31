# Confluence SDK

[Overview](README.md) · [Proof](Proof.md) · [Board formats](../context/API.md) · [Inherited stage diagrams](../quotient/API.md) · [Lab](app/Confluence.html)

## Share a computed future

With Node 24, run the following from this directory. The [two-digit example](control/fixture.js) adds five to a low digit and increments a high digit on carry. A delivery copies the high result into the low digit. Optional wire firings can leave a visible count even when their payload equals zero.

```js
const {compile}=require("./web/confluence.js");
const {board}=require("./control/fixture.js");
const {devices,wires,seed}=board();
const p=compile(devices,wires,"confluence");
const a=[seed(14)],b=[seed(0)];
const t=10n**100n;
p.runBig(a,t);
const answer=p.runBig(b,t);
const j=p.info().join;
console.log(j.donor.clocks,j.source.clocks,answer.work.shared);
const q=p.runBig(a,t-j.source.clocks+j.donor.clocks);
const assert=require("node:assert/strict");
assert.deepEqual(q.states,answer.states);
assert.deepEqual(q.counts.map((v,i)=>v-j.donor.counts[i]+j.source.counts[i]),answer.counts);
console.log(q.work.restored,q.work.built);
```

The two programs start from the same ROM and different low digits. Expect `10n 25n true` and `true 0`. Input B takes fifteen extra ticks to reach the recorded state. To check the endpoint, query A fifteen clocks earlier and translate every wire count. A return to the first input reuses its already built index. Run `make example` for an executable check.

## Construction

Import `compile` and `Refusal` from [web/confluence.js](web/confluence.js). Use `compile(devices,wires,policy="auto",options={})`. The board snapshot, watch and transfer formats follow [Context](../context/API.md). Create a new plan after changing descriptors. Each request begins with its own supplied state array. One state contains an eight-bit PC in pc, packed R3 through R0 in regs, four flags and sixteen numeric RAM nibbles in ram. All ordinary arrays must be dense.

| Policy | Behavior |
| --- | --- |
| confluence | Require certification and the new index. A failed proof or exhausted index throws Refusal. |
| compiled | Try the new index, then delegate to the Context automatic stack on refusal. |
| auto | Default. The inherited selector prices ordinary requests. Eligible one-vector programs can take the earlier rank decoder. Ordinary short requests may execute densely. |
| quotient | Explicitly use frozen Quotient. |
| context, rank, dense, feedback | Delegate these policies to the earlier engines. |

The optional boolean `share` defaults to true. False keeps two independent starts per specialization while disabling links. The optional safe nonnegative integer `uses` gives the estimated number of ordinary requests. Zero means unknown. Wide requests bypass ordinary pricing. Fallback can also refuse. Inspect work.mode after each call. Requesting a certificate or diagram warms the stage cache and can affect later pricing.

## Endpoints

| Method | Input |
| --- | --- |
| run(states,t) | Safe integer from zero through 2^48 guest clocks |
| measure(states,n) | Safe integer from zero through 2^40 positive returns |
| runBig(states,t) | Nonnegative BigInt clock horizon |
| measureBig(states,n) | Nonnegative BigInt return horizon |

A return goes to the certified entry PC residue after at least one instruction. The result contains states, elapsed clocks, ordered wire counts, hits as BigInt public masks and work. Publication stops after simultaneous delivery, including publication at the requested deadline. For Confluence, elapsed, counts, work.rounds, work.partial, work.steps, work.folded and work.skips have the budget's numerical type. Each call starts fresh counters. A host interaction that edits a state needs a new query. Long queries are valid for a closed digital interval.

| Field in work | Meaning on Confluence |
| --- | --- |
| joined | This request first established a cross-start link. |
| shared | This endpoint used a link, strictly after its source boundary. |
| restored | The selected starting state had a prior successful query and differs from the last successful Confluence start. |
| built, intervals | New extensions in this request and total private extensions on its route. Both are Numbers. |
| retained | Total private extensions for both roots in the active specialization. |
| tail | Null for an open route, otherwise cycle, independent or public. Linked routes inherit their donor's type. |
| rounds, partial | Complete returns and remaining ticks. |
| steps, folded | Scalar and summarized ticks. Their sum equals elapsed. |
| skips | Complete laps after the effective cycle origin. |
| probes, comparisons | Final stream inversion and index search comparisons. These exclude construction. |

A link may form exactly at a deadline. In that case joined is true and shared is false. A later request beyond that link has shared true. A restored root can also reuse a link.

## Inspection and bounds

`p.certificate(states)` and `p.diagram(states)` expose the [Quotient structural proof and actions](../quotient/API.md) with method confluence. `p.info()` reports the most recently inspected specialization. Its join is null or a copy containing the common state, source and donor. Each prefix has BigInt clocks, rounds and counts. Source is the newer branch. Donor is the sealed path supplying execution after the match. In a link, points and intervals describe the private prefix, and cycle is a certified repeat relative to this particular input. Retained counts extensions in this specialization and live sums across both specializations. They measure construction work. Use separate heap measurements for memory.

Two specializations are cached by entry PC and invariant upper registers in insertion order. Each has room for two starting states. A borrower pins its donor and can be replaced by a new input. A route with a link never donates to a third route. An open index can later extend and seal. A later donor can meet that route at its current frontier or later. Previously passed boundaries receive no retroactive search. An input that changes PC or specialization may need a fresh proof.

Each private route retains at most 4,096 extensions and 1,048,576 extension-wire pairs. The inherited single-device proof limits include 512 wires, 4,096 trace leaves, 4,096 decisions, 524,288 row-wire pairs and at most 256 ticks per return. A successful structural proof alone gives no guarantee that a given horizon will fit these budgets.
