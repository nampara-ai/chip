# Selection and the cost of learning a loop

The [selector](../web/select.js) keeps a frozen [Continuity](../../continuity/API.md) plan and a separate cache of guarded segments. A successful clock request can teach it a new checkpoint. Repeated requests from the same state can justify a bounded trial before Continuity would have paid for full compilation. The selector knows the board, entry, deadline, observed costs and an optional reuse hint. The laboratory owns every ROM fixture and expected answer.

## API

From the Chronicle directory, use Node 24.

```js
const {compile}=require("./web/select.js");
const devices=[{rom:[176,17,192,253],publish:0n,watches:[]}];
const plan=compile(devices,[],{uses:32,native:false});
const start=[{pc:0,regs:16,flags:0,ram:Array(16).fill(0)}];
const a=plan.runBig(start,8192n);
const b=plan.runBig(start,8201n);
console.log(b.work,plan.info().selector);
```

The four query methods, `certificate`, numeric ranges, input validation, native switch and refusal semantics follow Continuity. The certificate method invokes Continuity's symbolic compiler and can refuse independently. Construct a new plan after changing devices, ROMs, wires or watches. Inputs and returned states may be edited between queries.

| Option | Default | Meaning |
|---|---:|---|
| uses | 0 | Expected total requests, also passed through to Continuity |
| checkpoints | 8 | Up to 64 saved results per starting state, zero disables checkpoint reuse |
| probeLimit | 8192 | Maximum extra probe work units per call, range 0 through 262144 |
| probeWeight | 8 | Advisory cost per probe unit in direct tick equivalents, range 1 through 1024 |

The inherited plan applies its own resource caps. Zeroing the extra probe limit leaves Continuity's internal choices intact.

## Which results can be reused?

The extra routes require a single device, an empty wire table, a zero public mask and a positive clock deadline. Return-count requests, zero clocks, public events, communicating and multi-device boards go directly to Continuity. An exact key contains one fixed-width code unit for each of PC, register word, flags and all sixteen digits after input validation. Each field fits its slot. Keep eight starting states by recency and a bounded insertion queue of immutable private copies per starting state. A duplicate deadline shares the existing entry. At defaults the additional checkpoint store contains at most 64 states. The separate frozen segment cache admits up to 8192 rules with 32 per tag. Large deadlines consume space proportional to their integer widths.

For a requested deadline T, let P be the greatest cached deadline no later than T for this exact initial state. When T minus P is at most one 256-byte address-space traversal in ticks, the selector resumes a private copy by direct execution for that difference. A published event and wire receipt are impossible under these conditions. If the stored state is F raised to P applied to the input, the answer equals F raised to T by composition. A starting state that differs in any field gets its own key. The base case is a complete accepted result. Every later insertion preserves the invariant. For a checkpoint reply, `work.prefix` and `work.folded` both equal P, `steps` equals T minus P and `rounds` and `partial` are null. Checkpoints price exact repetition from a saved start. They confer no right to extend an invalidated assumption.

For a longer gap the segment trial always starts from the incoming state. The [frozen solver](../../continuity/web/segments.js) checks an exact PC, register and flags tag and every RAM digit read before overwrite on the recorded path. Each rule writes back the recorded changed digits and preserves the others. Repeating a rule requires the post-state to satisfy the rule again. If the solver hits its cap it returns no trajectory. Already proved rows can remain in its cache. The selector delegates the entire original query and records the discarded cost separately.

## Economic model

The 256-byte board size sets the short tail horizon. For each exact start, count consecutive increases in requested deadline up to seven. Use one plus this count or the remaining declared uses, whichever is larger, as the expected reuse horizon H. A fresh speculative probe requires H greater than one. A previously successful profile can price further probes without a growth signal. No new trial occurs when the board contains no branches, a previous Prism reply suggests a resident specialization, or a retry is still in backoff.

A work unit equals one scalar tick or one guarded rule application. Use frozen Context's [feature prior](../../context/web/policy.js) for setup price and marginal cost. The three advisory prices in direct tick equivalents are

* The deadline capped at the ordinary clock maximum for pricing only.
* Setup divided by H plus marginal cost.
* Probe weight times either a cold trial budget divided by H or a rolling estimate of successful probe work. Each new successful sample receives half the weight after the first.

Admit a trial when the third price is at most both other prices. A cold trial admits at most two board spans of work. A warm trial allows the greater of this floor and four times the rounded-up estimated work. Both respect the configured limit. A trial with zero folded clocks or exhausted budget resets the estimate. Retry requires an increase over that trial deadline of at least the consumed units times their price. These are configurable and fixed engineering heuristics. The segment work unit ignores variation in guard lengths and open-frame counts. A poor estimate affects host cost. Every selected result still requires exact execution.

A positive private reply carries `work.chronicleSelection`. The bid exposes visits, forecast horizon, optional candidate prices and admitted cap, actual extra probe units and nanoseconds, discard status and route. The top-level `info()` retains the inherited plan's own request counters. The nested `selector` record counts calls, repeats, profiles, restores, evictions, checkpoints, delegates, probes, overruns, accepted plus discarded probe units and time, and the discarded subsets. An exhausted probe used exactly its cap, since the solver tests the counter before each unit. These timers cover extra segment trials, including their lazy cache construction. Per-query setup, checkpoint management, validation and work inside the frozen delegated plan also consume host time. Use end-to-end measurements to include those costs.

## Development protocol

```sh
node tests/select.js
node lab/selector.js 24 > /tmp/selector.json
node lab/selector.js check /tmp/selector.json
```

The [test suite](../tests/select.js) compares ordinary and wide results to the separate Dispatch dense interpreter. It exercises every starting field and RAM digit, edited inputs, mutated replies, eviction, wrapping PCs, 512 split calls, tiny trial caps, huge deadlines, publications, wire counts, two devices, impossible returns and malformed evidence. It uses exact invariants with no timing thresholds.

The [panel](../lab/selector.js) uses known development cases. Launch with CPU affinity where available. Python 3 lowers the original supplied nest in memory. Its terminal self-jump makes arrival monotone. Exponential search and bisection use Number requests within range. A separate calculation combines the frozen child invocation costs and dense instruction replay for every requested prefix. It checks the final result against archived evidence, including a direct step from the predecessor and from the terminal state. Other cases use direct execution.

| Panel | Requests |
|---|---|
| arrival | Find the first terminal self-jump in the eight-level loop |
| window | Query one counter from the same reset at 32 successive deadlines 16 ticks apart |
| edits | Change the initial register word and digit zero on 32 requests, exercising profile turnover |
| changing | Six geometrically increasing deadlines on a shifting eight-digit payload, including a discarded probe |

Each panel runs frozen automatic, fixed dispatch, adaptive probes with checkpoints disabled and the complete adaptive plan. Fixed dispatch prepares both Dispatch dense and Continuity segments and uses the latter from 1024 ticks onward. The fixed route is a laboratory control for these bounded inputs. All policies disable the optional native worker. Each trial creates a fresh plan from loaded data in a warm Node process. One reference trial and four warmups per route precede 24 timed permutations of the four policies, repeatable in multiples of 24. The clock covers plan construction, request generation, execution and retaining replies. Correctness comparisons happen outside the measured interval. Initial latency includes construction and the first request, which is zero ticks in the arrival search.

The result retains raw nanosecond measurements, measured order, work counters, median total, nearest-rank 95th percentile, median build and first response, paired win counts, and median of the per-trial automatic time divided by the policy time. Values above one favor the tested policy. A replay regenerates and checks the trajectories and work ledger, verifies order, nesting and nonnegative integer timing fields, and recomputes the statistical summaries. It cannot establish the origin of an arbitrary plausible replacement timestamp. The panel addresses method selection on familiar cases. Generalization requires separate frozen campaigns.
