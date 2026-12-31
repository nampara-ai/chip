# Using the projection compiler

[Implementation](web/projection.js) · [Input structures](../dispatch/Portable.md) · [C export and deployment](native/README.md) · [Correctness](Proof.md)

## Portable entry point

Use CommonJS on Node.js 24. In a browser load the previous compiler first and then projection.js as classic scripts. The lexical binding Projection exposes compile and emitC. Generated execution uses the host JavaScript Function constructor with arithmetic and indices derived from the validated machine description. A browser configuration that blocks dynamic code with EvalError takes the Dispatch fallback. The [offline application](app/Projection.html) already includes both runtimes.

The example below uses a small periodic image. RAM digit zero increments once per four shared clocks, the PC rotates through the padded address space, and the last store determines the observable register value. Try varying the starting digit, then change register one and inspect the new specialization.

```js
const {compile}=require("./web/projection.js");
const tile=[0xb0,0x11,0xc0,0];
const rom=Array.from({length:256},(_,i)=>tile[i%tile.length]);
const machine={rom,watches:[],publish:0n};
const state={pc:0,regs:16,flags:0,ram:Array(16).fill(0)};
const plan=compile([machine],[],"auto",{uses:8});
const answer=plan.run([state],4000003);
console.log(answer.elapsed,answer.states[0].ram[0],answer.states[0].pc);
console.log(plan.info().projection);
```

The result is 4,000,003 clocks, digit one and PC three. The reduced key has four bits. An interval contains four clocks. The last three explicit instructions include a store.

## Inputs and results

Call compile with a dense device array, a wire array, an optional policy string, and optional settings. The descriptors, post-instruction watch semantics, simultaneous delivery, exact deadline contract and numeric bounds are the [Dispatch interface](../dispatch/Portable.md). Use plain arrays and ordinary data objects that structuredClone can copy. The compiler snapshots its inputs. Supply changed firmware, observations or wiring through a fresh plan. Arbitrary state edits at request boundaries can reuse a plan.

A plan has run(states, limit) and info(). Calling run returns fresh states, all public masks in hits, elapsed shared clocks, firing counts per wire and a work object. A successful positive deadline returns at the earliest public clock or at the requested limit, including all simultaneous writes. Keep one caller per plan. Limit synchronous work to a duration suitable for the embedding application. High limits are a numeric capability. Some workloads still execute every interval.

| Policy | Behavior |
| --- | --- |
| auto | Default. Estimate whether to prepare a specialized program and whether to use components or the whole network. |
| project | Attempt projection immediately, using components whenever eligible. |
| parts | Alias for the component preference. |
| whole | Attempt projection with a single network kernel. |
| legacy | Run the earlier adaptive Dispatch scheduler. |
| dense | Run the earlier synchronous interpreter. |
| sparse | Run the earlier sparse scheduler. |

The first four policies can use Dispatch for incomplete intervals, proof refusal, resource limits or a public stop. The optional settings object has uses, a nonnegative safe integer with zero denoting an unspecified number of calls. This is a prediction of the total number of calls through a plan. The simulation remains correct when the estimate is wrong.

## Reading the accounting

The work record reports steps for individually evaluated guest instructions including replay, compiled for guest instructions represented by explicit generated intervals, and folded for committed guest instructions covered by exact repetition. Divide their sum by the device count only for synchronized runs with zero replay overhead. A generated interval can be checked for a public event and discarded. Its extra host work appears in timing and in probes, outside committed guest-clock accounting.

Mode is project, dense or sparse. A projected request identifies its kernel variant as whole or parts. Groups counts independent kernels on that request. The fallback reports its own group count. Switches includes changes between generated variants and handoff to the old engine. Replays counts abandoned overshoots in the old scheduler. Neither number expresses CPU frequency.

The info() report includes the original plan's summary, call and kernel build counts, phase and invariant matches under reuses, recent prices and the reason for the most recent fallback. The projection entry may be null. It describes the most recently selected specialization and can persist during a short request handled by the old engine.

| Report field | Meaning |
| --- | --- |
| clocks | Shared clocks in one proved interval |
| pcStrides | Per-device additive PC change modulo 256 |
| key | Retained nibble indices, sorted in processor order |
| liveBits | Four times the number of retained nibbles |
| constantBits | Bits whose expressions pass through unchanged |
| scratchBits | Bits recovered from a bounded suffix of complete updates |
| history | Suffix length in intervals |
| groups | Available independent components, before a possible whole-network choice |
| signals | A public event remains possible in the analysis |
| nodes | Expressions created while analyzing a whole interval |
| bytes | Character count of generated ASCII function bodies for the cached variants of this specialization |

For index j in key, the device number is the integer part of j divided by 21. Its remainder selects one of four registers, then flags at four, then RAM digits zero through fifteen at five through twenty. The three bit counts plus eight PC bits per device sum to the machine's complete state width. Invariant values still occupy storage and can require entry comparisons. The key width measures what must be compared to detect a repeat.

## Selection and bounds

Automatic mode uses the earlier scheduler for requests under 512 clocks before a first specialization or under 64 clocks once a plan is cached. A recent public spacing below 96 clocks favors Dispatch on 31 of every 32 calls with limits below two to the thirty-second power. The spacing estimate gives the latest observed stop weight three quarters. A completed silent request raises a finite estimate to at least that request length.

On the first specialization, an estimated investment of 8,192 units per device plus 512 per link represents setup cost. A fallback sample charges individual guest instructions evaluated plus 32 per replay. Accrued credit stops at the investment. Forecast cost gives each new sample weight three quarters after initialization. A call can promote when accrued credit plus projected remaining work reaches the investment. Very long requests at or above two to the twentieth clocks can promote immediately. Declaring a single use moves this eager threshold to two to the twenty-fourth clocks. These are engineering estimates. They do not measure actual setup time on the current CPU.

At most four specializations and sixteen structural refusal records are retained per plan. A public predicate, a single component or a forced whole-network choice uses one kernel. Otherwise automatic mode starts with separate components. At most 65,536 complete intervals per request are eligible for trial of a merged alternative after at least four projected requests. After observing both paths the kernel timer uses smoothed milliseconds per committed interval, with an occasional trial of the alternate path. Longer requests keep the component decomposition to limit exposure to a large joint period. The anticipated reuse setting affects promotion, and the measured prices guide selection between generated kernels. Only actual benchmark data can establish the cost on a particular host.

The current implementation accepts at most 12,000 expression nodes, a million binary simplification visits and 200,000 generated body characters for one variant. Scope and control-flow bounds are given in the [derivation](Proof.md). The prior entry point preserves execution when the narrower representation is unavailable. The C export function requires a successful specialization and reports refusal to its caller.
