# Using the weighted compiler

[Input descriptors and routing](../dispatch/Portable.md) · [Weighted engine](web/weighted.js) · [Second selector](challenger/selector.js) · [Proof](Proof.md) · [Native prefix API](native/README.md)

## Minimal example

Run from this directory with Node.js 24. The example loop takes eight clocks when the new digit is nonzero and six at zero. Every tile is identical. The PC advances eight bytes per round and wraps at 256.

```js
const {compile}=require("./challenger/selector.js");
const tile=[0xb0,0x11,0xc0,0xd3,0,0,0,0];
const rom=Array.from({length:256},(_,i)=>tile[i%tile.length]);
const devices=[{rom,watches:[],publish:0n}];
const states=[{pc:0,regs:16,flags:0,ram:Array(16).fill(0)}];
const plan=compile(devices,[],"auto",{uses:3});
const result=plan.measure(states,16);
const before=plan.run(states,result.elapsed-1);
const after=plan.run(states,result.elapsed);
console.log(result.elapsed,before.states[0].pc,after.states[0].pc);
```

Expected output is 126, 127 and 128. Inspect each reply's states, hits, counts, elapsed and work. To continue from a result, pass its states to the next call. For separate experiments on the same board pass the desired starting states each time. The compiler owns a snapshot of the descriptors. Rebuild it after changing the program, wiring, watches or publication masks.

## Engines and calls

Both modules expose compile(devices, wires, policy, options). The original is in [web](web/weighted.js), the revised automatic policy in [challenger](challenger/selector.js). The browser [lab](app/Weighted.html) includes both. Each plan serves sequential calls. A different engine or prior history can alter timing and work counters. State, elapsed clocks, public masks and wire count vectors obey one contract.

* **auto** selects among Dispatch, Projection and Weighted. A nonnegative safe integer options.uses gives the anticipated total calls over this plan. Zero or omission means unknown. The ordinary run policy prices the remaining uses, floored at one. Calls to measure explicitly use the weighted engine. Under the revised policy its nested engine has separate price history.
* **weighted** requests guarded execution, including handoff at the first unsupported return or saturation. **dispatch** uses the earlier adaptive interpreter. **dense** and **sparse** select its execution modes.
* **projection** uses the earlier automatic Projection policy. **project** explicitly requests Projection compilation with its original fallback. The policy and actual execution mode can differ.
* **run(states, clocks)** consumes clocks up to its budget or through the first public hit. Zero gives an unchanged snapshot. **measure(states, rounds)** consumes complete first returns, stopping at an earlier publication or a 256-clock cut. A hit on the return clock counts that completed round. A hit inside the round includes the partial clocks. Check work.rounds, work.partial, work.cuts and hits to distinguish these outcomes.
* **info()** returns plan diagnostics. Inspect decision for the most recent policy choice. The original plan reports the latest static shape and cache banks. The revised selector additionally exposes calls and estimated observation gap. It includes weighted details after that engine has been created.
* **certificate(states, rounds)** uses a separate cold engine for one unobserved device with zero wires and complete returns. It disables periodic folding and emits up to 65,536 graph nodes and 65,536 applied node IDs. A missing return, overflow or unsupported board throws. The output contains result, phase mask, nodes and the indices used in execution order. See the [native exporter](native/emit.js) for power-of-two images.

The portable input is a dense array of device descriptors with ordinary integer fields. Use BigInt for publication and trigger masks. States pack R0 into the lowest four bits of regs. Flags use bits zero through three for Z, C, N and V. Use the [existing predicate format](../dispatch/Portable.md) for post-instruction watches. Every firing wire contributes one event, including a zero-valued operation. A public stop returns the entire simultaneous public mask vector. The host sees the delivered snapshot. Private events have cumulative counts. To inspect private event timing, publish the event or set explicit deadlines.

## Ranges and accounting

For n devices, clocks are safe nonnegative integers at most min(2^48, floor((2^53 − 1)/(2n))). Divide the bound by 256 and round down for rounds. These are arithmetic limits. Board memory and run time depend on the program. The compiler retains at most four anchor banks. Per bank it keeps at most 49 levels. The capacity per level is floor(16384 / (21n + m + 4)), clamped between 2 and 128, with m wires. A rule may include every touched nibble and a count per wire. Total memory can exceed the host's resources well below the input-validation limits.

| Field | Interpretation |
| --- | --- |
| elapsed | Shared clocks completed, including the stopping clock |
| states, hits, counts | Fresh architectural states, one public BigInt mask per device and one integer per wire |
| work.mode | Actual execution path, including prior-engine modes |
| work.compiled | Device instructions evaluated inside a compiled kernel or the decoded weighted engine |
| work.folded | Device instructions represented by rules or periodic folding |
| work.steps | Device instructions executed by the prior interpreter, including speculative group work |
| work.replays | Number of group replays, separate from the work already charged |
| work.rounds | Complete returns covered by the weighted portion of this call |
| work.partial | Unfinished primitive clocks and any suffix delegated to Dispatch |
| work.cuts, work.saturated | A 256-clock incomplete primitive and the optional low-reuse handoff flag |
| work.builds, work.reuses, work.compositions | Primitive constructions, applied cached nodes and binary joins |
| work.top | Largest applied cache exponent, zero also for an all-primitive call |
| work.minCost, work.maxCost | Extremes of completed primitives materialized in this call, zero if none |
| work.periodRounds, work.periodClocks | A detected projected recurrence, if present, even when another copy would exceed the budget |
| work.skippedRounds | Complete returns covered by rules or repeated segments |

In the absence of group replays, steps + compiled + folded equals n times elapsed. A replay can add work above that product. An internal recurrence shortcut uses complete nibble equality plus PC residues. A cached rule can apply without that equality. No cycle-skipping throughput metric applies to an indexed query.

## Price diagnostics

The first selector evaluates six log-price regressions for first and later use of three methods. The 20 features include the intercept, log horizon and its square, device and edge density, active tests, reachable sites and conditional branches, possible cost span, variable and open path flags, publications, horizon interactions, minimum return time and existence of a return. The reachability pass explores both conditional edges for 256 clocks. Its overestimate guides price, never control flow. A unit ridge penalty on normalized nonconstant coefficients stabilizes fitting. The [fit](train/fit.py) consumes medians from [training samples](train/calibration.json). Initial and later price use separate regressions. New observations update smoothed clipped log residuals and public spacing. A variable return beyond the training range routes to Weighted.

The [second fit and decision procedure](challenger/README.md) uses structural statistics, direct backend costs and a small regression tree. This policy initializes Dispatch for validation, then builds other plans lazily. Its automatic path routes every request above the largest calibration budget to Weighted. Neither policy promises bounded latency. Use a small validation run before very large queries on unfamiliar programs. Establish reuse and monitor elapsed work across increasing horizons. For interactive systems cap each synchronous request or run the engine in a worker.

Decision estimate, setup, saving and actual use nanoseconds. Estimate is a forecast for the remaining calls. Setup estimates additional cold cost. Saving is the predicted difference from Dispatch. Actual measures this call inside the policy after selection. BreakEven, when present, is the first positive number of uses at which a better sustained rate offsets the initial disadvantage. It may be null. The full external timers in both benchmark harnesses include common work, setup, policy selection and response construction. Their absolute results depend on host and runtime warmup.
