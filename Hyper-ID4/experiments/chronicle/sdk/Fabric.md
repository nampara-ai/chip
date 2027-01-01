# Clocks and scheduled communication

[Implementation](../web/fabric.js) · [Tests](../tests/fabric.js) · [Frozen board oracle](../../dispatch/web/compiler.js)

Load `web/fabric.js` in a browser as `ChronicleFabric`, or import it from Node using CommonJS. All clocks have their epoch at zero. Their domain is the set of nonnegative integer ticks. Supply BigInt or exact safe integers. The clock API always returns BigInt times or counts, with null for an event that never occurs.

## Construct a pulse train

```js
const F=require("./web/fabric.js");
const drive=F.gaps([7,3,4,6]);
const take=F.gate(drive,[0,1,1]);
const everyThird=F.compose(take,F.divider(3,1));
const n=everyThird.count(10n**30n);
const t=everyThird.select(n);
const next=everyThird.next(t);
```

`count(t)` is the number of pulses on ticks one through t inclusive. `select(k)` locates pulse k, starting at one. `next(t)` finds the first pulse strictly after t. Each clock emits at most once in a tick. Multiple clocks may fire together. `period` gives a certified repeat length, and `pulses` gives the total per repeat. A valid repeat length can be a multiple of the minimal period.

* `divider(u,r=0n)` emits whenever the incoming count plus r reaches a multiple of u. Require positive u and $0\le r<u$. Its count is $\lfloor(t+r)/u\rfloor$, and pulse k is at $ku-r$.
* `gaps(delays)` receives positive times between successive pulses including the gap to pulse one. The list repeats forever. The compiler saves prefix sums. Counting uses whole laps and an upper bound search through these sums. Selecting uses whole laps and one indexed sum.
* `gate(parent,pattern)` selects parent pulses by a repeating array of numbers zero or one. Pattern element zero controls the very first parent pulse. An all-zero word emits nothing. The compiler saves prefix ranks and one-based selected positions.
* `compose(parent,child)` supplies a tick to the child for every pulse of the parent. If A and B are the two counts, the result is $B(A(t))$. Selecting first finds the required parent pulse number by selecting in B, then selects that pulse in A.
* `phaseAt(t)` gives the last primitive's phase. A divider uses the incoming tick count plus its offset modulo its period. A gate uses the parent pulse count modulo pattern length. A gap word uses incoming ticks modulo total duration. Composition merges adjacent dividers. Retain the absolute tick to resume a composite.

For two dividers with parameters $(u,r)$ then $(v,s)$, let $t+r=mu+j$ with $0\le j<u$. The composite pulse count is $\lfloor(m+s)/v\rfloor$. Dividing $t+r+us$ by $uv$ produces the same quotient, since $j$ is smaller than u. The compiler merges the pair into a single divider of period $uv$ and offset $r+us$.

More generally suppose a parent repeats after P ticks with Q pulses, and a child repeats after R of its ticks with S pulses. Write $g=\gcd(Q,R)$. Repeating the parent $R/g$ times gives the child $QR/g$ pulses, an integer multiple of R. Both phases restart. The composed period is $PR/g$ and the pulse total is $QS/g$. This also covers a permanently disabled parent when $Q=0$. The computation uses integer arithmetic throughout.

## Schedule private channels

```js
const F=require("./web/fabric.js");
const board=F.compile({
  size:2,
  wires:[
    {clock:F.divider(2),mode:"add",digit:0,value:3},
    {clock:F.divider(3),mode:"xor",digit:0,value:8},
    {clock:F.divider(100),mode:"set",digit:1,source:0,publish:true}
  ],
  reads:[{clock:F.divider(64),digit:0}]
});
const a=board.run([0,0],0n,300n,[{at:19n,digit:1,value:6}]);
const b=board.run(a.ram,a.at,300n);
```

The first call returns a read at tick 64. The second reaches the first public delivery at tick 100. Both calls include all deliveries at their stopping tick.

`compile({size,wires,reads=[],limit=65536})` copies the specification. Each wire specifies a clock produced by this module, target digit, mode set, xor or add, and optional boolean publish. Choose a constant nibble `value` or a `source` digit with optional signed-byte scale and bias. The defaults are one and zero. The dynamic payload is the low nibble of source times scale plus bias. A scale divisible by sixteen makes the payload constant. `info()` reports the dynamic wires, the constant groups by digit, their period and whether each group commutes. These diagnostics are detached.

`run(ram,from,to,edits=[])` begins with the supplied nibble array after tick from. Only ticks in $(from,to]$ can contribute. Edits are chronological records `{at,digit,value}` within that interval. The same input can be reused. Stop at the earliest requested deadline, scheduled read barrier or public pulse. The stopping tick is processed completely. The order inside each tick is fixed.

1. Sample all read barriers and dynamic payloads from the common incoming state.
2. Apply every matching set, then every xor, then every add. Preserve input wire order within a mode.
3. Capture the result in `observed`, with all public wire IDs in `hits`, and pre-delivery samples in `reads`. If a read and publication coincide the status is published and both are reported.
4. Apply edits in input order. Return `ram` as the resumable post-edit state. Any edits scheduled after the actual stop remain with the caller.

The receipt includes absolute `at`, relative `elapsed`, both as BigInt, and a BigInt count for each wire in input order. Use the returned RAM and absolute tick with the remaining edits to continue. A change to the schedule requires a new plan. A state-dependent controller can stop on a scheduled read, evaluate the next decision and submit the resulting schedule. The operation covers the specified channels. It cannot certify an unmodeled read or an unannounced external input.

### Correctness and costs

A constant wire defines one function on sixteen possible inputs. The compiler verifies pairwise commutation for every input among the distinct functions active on a digit. A permutation of the event list is a sequence of adjacent swaps. Pairwise commutation justifies every swap, so counts suffice. Addition uses the count modulo sixteen, XOR uses parity, and a set uses the positive-count predicate.

For other constant groups, sort occurrences by tick, mode and wire ID. Each is a sixteen-entry function. A common period is the least common multiple of the clocks' certified periods. Any interval of that duration has the same relative event order as its successor at that phase. When two or more whole periods fit, build one ordered map from the interval's actual starting phase, apply its power by squaring, and replay the partial prefix. Each composition costs sixteen table lookups. A shorter request enumerates the requested events. If the joint period exceeds the representation budget, bounded event enumeration remains available.

For dynamic deliveries at tick t, advance each source and target to $t-1$ before applying any payload. Take all source snapshots. Merge constant events on those same targets at t with the dynamic events, preserving the complete tick order. Other private digits retain their own earlier cursor. A full overwrite by an external edit may discard pending private work because all earlier observable reads have already been served and event counts follow independently from the clocks. By induction over these cuts, each digit is either current or recoverable by its own pending constant stream. Resolve every remaining digit at the requested stop.

A single dynamic event can require a cut on several channels. An unrelated digit can retain a single evaluation window across many such events. `work.windows` counts nonempty constant-group intervals actually evaluated on each digit. `work.visits` counts constant wires visited by those intervals. `work.orderedEvents` counts materialized calendar entries and static deliveries merged into dynamic ticks. `work.dynamic`, `work.edits`, `work.counted`, `work.periodCopies`, `work.squares` and `work.clockPulses` distinguish dynamic pulses, edits consumed, grouped pulse counts, included full periods, map squarings and total deliveries. These counters measure different quantities and may overlap.

Counting or selecting costs a pass through the clock's primitive layers. Each gap rank adds a logarithmic search. Sorting K expanded deliveries costs $O(K\log K)$ comparisons. Map powers use logarithmically many compositions in the repeat count. Integer operations also depend on operand width. No speed guarantee follows from eligibility.

## Execute checked ID4 boards

`compileBoard(devices,wires,{limit})` accepts a restricted set of [Dispatch](../../dispatch/web/compiler.js) boards. It provides `run(states,t)` for safe Number deadlines and `runBig(states,t)` for BigInt deadlines. Supply the actual starting PC, registers, flags and sixteen RAM digits of each device. An external intervention uses a new call with edited states. The compiler checks all supplied ROM bytes. Supported instructions are NOP, branches testing fixed zero or carry flags, and unconditional jumps. ROM padding is zero. Watches use opcode and post-instruction PC masks. Wires can carry a register nibble, flags, a RAM nibble or a constant. A PC source requires a scale congruent to zero modulo sixteen.

The allowed instructions leave registers, flags and RAM intact before deliveries. For a fixed entry each PC path therefore repeats within 256 distinct positions independently of the wire traffic. The compiler traces the actual path, records masks using the executed opcode and resulting PC, and locates the first public tick. It uses the largest transient length among devices as a common initial interval. Each wire receives its own pulse pattern for that bounded interval and another for its source's recurring path starting at the common boundary. A trigger with several matching watch bits still contributes one pulse per tick. Constant and dynamic payloads then follow the scheduling proof above. The compiler restores the exact PC of each device at the requested stop, preserves registers and flags, and returns all post-delivery RAM, wire counts and published watch masks. Reusing a profile requires identical incoming PC, registers and flags for every device. RAM edits alone retain eligibility.

The board route retains the most recent entry profile. `info().builds` counts constructions. `work.parts` reports communication costs separately for the transient and recurrent intervals. The number API may contain BigInt work diagnostics. A wire count is bounded by elapsed ticks. For ordinary richer ID4 instruction streams use the main Chronicle engine or frozen Continuity within their admission limits.

## Admission and tests

Invalid inputs throw a TypeError or RangeError. Unsupported ROM actions, varying PC payloads and expansion or clock construction limits throw `F.Refusal`. No partial answer is committed. The private scheduler allows 1 to 65,536 slots, up to 65,536 wires and read barriers each, and up to 1,048,576 chronological edits. Each gate or gap word holds 1 to 65,536 entries. Primitive depth after divider merging is bounded by 256 and each cumulative clock period fits 4,096 bits. The board adapter accepts 1 to 256 devices and up to 4,096 wires.

The per-interval expansion limit ranges from zero to 1,048,576. Each dynamic occurrence, enumerated calendar row and inspection of a constant wire sharing a dynamic target at that tick consumes one unit. The remaining amount appears in `work.left`. Extra constant-wire visits beyond the original wire count are bounded by twice the limit. These guards cap combinatorial work. Clock arithmetic, input preparation, sorting, and checking still have costs.

From the Chronicle directory run `node tests/fabric.js`. The suite checks divider composition, gated words, wide inversion, all nibble input triples for addition and XOR, chronological edits, public and read ties, rejected claims, isolation across feedback and generated hardware comparisons. It checks every deadline zero through 256 on a generated board, exercises edited entries, and tests a second board at a 161-bit deadline against a separately stepped post-transient period. The seeded campaign adds irregular nested schedules checked against per-tick pulse expansion, feedback boards compared with Dispatch and Continuity scalar execution, and long noncommuting schedules checked by direct scalar orbit reduction. The development seeds appear in the tests. The release draw is supplied externally after the freeze.
