# Parcel sorter compiler

The input is a Chronicle factory configuration. Foundry compiles it into an event schedule and a set of short ID4 ROMs. The host drives the clocks, passes input digits, routes outputs and holds long counters. Guest instructions compute the queue predicates, dispatch, admission, digit updates, full edges and telemetry. The application publishes observations after complete factory ticks. A factory tick can require zero, one or many ID4 instructions.

## Running a sorter

From the Foundry directory, use Node with CommonJS.

```js
const F=require("./web/factory.js");
const sorter=F.create(F.demo(2));
const start=sorter.initial();
const watch={cell:0,event:"full"};
const x=sorter.advance(start,50000n,watch);
const y=sorter.direct(start,50000n,watch);
const stop=sorter.edit(x.state,{cell:0,enabled:false});
const z=sorter.advance(stop,1000000000000n);
console.log(x.hit,x.work,y.work,z.state);
const {name,inputs}=y.lastCall;
console.log(sorter.trace(name,inputs));
```

For classic browser scripts load Continuity's `web/scalar.js`, Chronicle's `web/fabric.js`, `web/history.js`, `app/factory.js`, then Foundry's `web/cell.js` and `web/factory.js`. The browser entry point is `FoundryFactory`.

`create(spec)` accepts an array of 1 to 512 independent cells. Each cell has a service `period`, an optional `phase` defaulting to zero and 1 to 16 `lanes`. Every lane has its own period and phase plus a capacity from 1 to 65,535. Periods are integers from 1 to one billion. Phases lie in the half-open interval from zero to the period. The frozen normalized configuration is available as `config`.

The state has an absolute BigInt tick `t` and a `cells` array. A cell has numeric queues `q`, a round-robin cursor `turn`, a four-bit `bus`, Boolean `packing` and `enabled` lane switches, BigInt `shipped` and `blocked` lane counters and a BigInt `idle` count. Chronicle supplies normalization, initial state, edits and a zero-duration input validation and copy. The compiled paths execute their own scheduler.

| Method | Contract |
| --- | --- |
| `advance(state,delta,watch)` | Apply checked transition tables, guarded lane transfers and exact repetitions. |
| `direct(state,delta,watch)` | Run every requested ROM call in the frozen Continuity scalar interpreter. All guest instructions are stepped. |
| `scalar(state,delta,watch)` | Run the frozen Chronicle application oracle one factory tick at a time. |
| `edit(state,{cell,enabled,lane})` | Return a copy with one lane switched. Omitting lane switches the packer. |
| `history()` | Create Chronicle history with checked replay, timed edits, checkpoints and forks. |
| `trace(name,inputs)` | Return every ID4 state of a single call, including entry and return. Omitted inputs select the highest legal value of each argument. |

Queries take a nonnegative BigInt duration and return `state`, `hit` and `work`. A watch names one cell and one event among `shipped`, `blocked` and `full`. A hit records `t`, `cell`, `event` and all matching lane indices at the earliest tick. Other cells stop at that same tick. A missing hit is null. The two compiled routes also return `lastCall`, an example from the last physically evaluated routine in traversal order, or null for an empty schedule. Its tick may precede the final tick because of folds and cell ordering. Trace a routine by passing this record's name and inputs to `trace`.

## Application binary interface

Each entry of `images` includes the ROM bytes, name, constant, argument names and radices, output names, single-assignment equations, row count and shortest and longest path lengths. The compiler specializes capacity digits, cursor successors and pulse weights from the configuration. It interns identical operations within a build.

The host starts a fresh processor at PC zero with all registers, flags and RAM cleared. It writes consecutive input nibbles starting at RAM zero. Boolean inputs have radix two. The guest returns by reaching the last byte of the image, a self-jump. Timing stops immediately before that instruction. Results occupy consecutive nibbles starting at RAM eight. Other RAM is scratch. Registers, flags and scratch are local to a call. Each call takes at most 256 instructions. An observation at an interior guest PC is available through direct trace. Cross-call watch times belong to the factory clock.

The compiler emits loads, moves, arithmetic, stores and short forward branches. Each ordinary binary equation costs five instructions. Selection loads a variable so its zero flag is defined, branches on zero, loads the selected value and stores it. The true path costs five instructions and the false path four. For carry and borrow, the guest executes an arithmetic operation then tests carry and writes a Boolean. The taken path costs seven instructions and the fallthrough path eight. Subtraction sets carry on absence of a borrow.

For each legal argument tuple the build evaluates the equations and checks their outputs against a separate operation law. It then steps the emitted ROM and requires the entire RAM and path cost to agree with the equation evaluator. The table stores the law outputs and verified cost at the mixed-radix index. Exhaustion covers even input combinations unreachable in a valid sorter. Across all possible specializations there are 44 distinct routines and 3,292 input rows.

## Correctness argument

Let a pulse of period p and phase h occur at integer time t exactly when p divides t+h. The next pulse after a is a+p-((a+h) mod p). The scheduler takes the earliest pending time and processes every coincident pulse. Each pending time advances by its period. The resulting sequence contains every observable tick in the interval (start,end] exactly once per active cell. A tick without pulses changes no state.

At a service pulse the host scans the lanes once, beginning at the original cursor. Each queue is represented in the minimum number of base-16 digits needed for its capacity. The `summary` operation extends two accumulators. Occupied is the disjunction of nonzero digits visited so far. Matched is the conjunction of equalities with the corresponding capacity digits. Their initial values are false and true. Induction over the digits proves the final predicates.

The `dispatch` operation takes a lane exactly when packing is enabled, no earlier lane was chosen and the queue is occupied. It preserves an earlier selection and updates the cursor to the chosen lane's successor. Induction over the scan proves uniqueness and round-robin priority. Its final idle bit is set exactly when packing is enabled and the scan found no work. Disabling a feed permits existing stock to drain.

For queue value q, capacity K and take bit d, occupancy after service is q-d. On a feed pulse `admit` accepts an enabled feed if q differs from K or d is one. This is equivalent to q-d being below K. Every other enabled arrival increments the blocked counter. If the acceptance bit is a, the new queue lies in [0,K] and equals q+a-d. Each `adjust` row satisfies

\[
u+a-d=v+16(c-b)
\]

for input digit u, result digit v, outgoing carry c and borrow b. The two outgoing bits cannot both be set. Multiplying each row identity by the corresponding power of sixteen and summing cancels all interior transfers. The queue bound implies zero final transfer. The engine checks that condition. A full event is a transition from below capacity to exactly capacity, so a same-tick departure and replacement in a full lane produces no rising edge.

The bus adds each raw lane pulse weight (twice the lane index plus one) and each raw service pulse weight eight modulo sixteen. Addition by eight agrees with XOR by eight on a nibble. These updates run even when switches are disabled. The signal law is a translation with constant path cost on all sixteen bus values. The compiler checks the constant cost. The bus has no influence on any other routine.

### Two reuse rules

A guarded lane transfer starts after telemetry and any service scan. Its inputs are the lane queue, service pulse bit, arrival pulse bit and take bit. The lane's configuration and enabled switch remain fixed during the query. A service scan has already determined equality with capacity from that same queue. An arrival without service computes equality inside the transfer. The four inputs therefore determine the new queue, blocked bit, rising edge, call count and guest clocks. These five quantities include all observable effects of that transfer. Each lane retains up to 128 slots in a query-local direct-mapped table. A hit requires equality of the full key. The table is enabled when the duration spans at least two periods of either relevant clock. Replacement and bypass affect physical work alone.

For a whole-cell fold let P be the least common multiple of every raw pulse period. At event boundaries compare the tuple of time modulo P, cursor and every queue. Equal tuples imply identical future pulse offsets, choices, watch events and call costs. Switches stay fixed. Counters never feed back. The bus changes by a fixed additive displacement over the intervening span. If the span is L and the remaining duration is D, repeat it floor(D/L) times. Add the observed counter and clock differences multiplied by the copy count, add the bus displacement modulo sixteen and advance every pending pulse by the same multiple of L. A watched run would already have returned upon encountering a hit in that span. Hence the repeated portion has no missed hit. Ordinary scheduling handles the remaining suffix. Independent cells can be evaluated in any order once the watched cell fixes the deadline.

### Limits and accounting

`work.blocks` counts visited cell event ticks. `records` and `evictions` count inserted and discarded whole-cell keys. `repeatedCellTicks` sums factory ticks covered by whole-cell repetitions, including quiet ticks, across cells. `laneHits` and `reusedCalls` count lane transfer reuse outside those repetitions. `lookups` counts physically evaluated ABI rows. `calls` and `clocks` are BigInt totals for the logical ID4 execution. `steps` counts guest instructions actually stepped during the query. Direct mode has `BigInt(steps) === clocks`. Construction work is accounted separately in the lab.

The horizon, absolute times and application counters must fit in 4,096 unsigned bits. Each query permits two million visited cell event ticks, twelve million checked lookups or one million direct calls. A raw tick requires at most 321 calls, each bounded by 256 instructions. Thus even the conservative unfolded subtotal of 164,352,000,000 clocks fits in an exact JavaScript integer. Whole-cell products and accumulated totals use BigInt. A cell retains at most 8,192 repetition records at once. Reaching that limit clears the records and resumes exact scheduling. Exhausting a work budget raises a range error and leaves the input unchanged. Large relatively prime periods and long transients can exhaust these budgets.

## Validation and timing

Run `node tests/factory.js` or supply a seed and a positive program count. The suite compares all routine instruction prefixes with Dispatch dense execution, checking PC, registers, flags, RAM and the return watch. It damages one output store per image, substitutes a shorter equal-RAM path and introduces a nonreturning loop. Application tests compare direct execution, checked execution and Chronicle scalar, verify parcel conservation and telemetry, split intervals at arbitrary times, replay first-hit predecessors, edit and fork histories, stress carry boundaries and check huge horizons against Chronicle automatic evaluation. The interpreter implementations share ISA conventions. The mathematical operation laws and independent application model supply additional checks.

Run `node lab/factory.js > factory.json` and `node lab/factory.js --check factory.json`. The ledger includes nine fresh builds, eight measured queries per method after one warmup, rotating method order and retaining the raw nanoseconds. The four moderate cases compare checked execution, direct scalar ID4 execution, Chronicle automatic scheduling and Chronicle tick-by-tick application execution. A trillion-tick case compares the two analytical engines. The checker recomputes medians and reruns the application cases to validate work counts. Wall times remain observations from the recorded machine. Raw timing authenticity cannot be inferred from internal consistency.

The factory exercises an ID4 coprocessor ABI. The host schedules pulses and transports queue data outside the guest. Reporting factory ticks per second, logical ID4 clocks per query and directly stepped ID4 instructions separately preserves that distinction.
