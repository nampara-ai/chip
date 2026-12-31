# Composing processors with private interactions

[Interface](tree.h) · [Scheduler](tree.c) · [Differential and analytical tests](test_tree.c)

A group of processors can handle local events internally and return its next externally visible event as a single unit. The caller can nest groups up to 32 group levels deep. Each leaf has a private processor state. The root caller supplies a common clock budget and the maximum speculative window per group. The implementation visits children sequentially on the host.

## Boundary contract

An `Id4Unit` with a live runtime is a leaf. Supply its watch array and count. Every match is visible to its immediate parent. An internal unit has a nonempty child array, optional links and a `forward` mask. The zero mask makes a group's events private. Use `UINT64_MAX` to forward every surviving match. The mask applies separately to every descendant leaf's hit bits, preserving source identity and all ties.

Pass one `Id4Port` per leaf in depth-first child order. Each port holds the input state. Incoming hit fields are ignored. A link names source and target leaf indices relative to its own group in that same order. It fires exactly once if any selected trigger bit appears at its source. Each firing adds the signed delta to one target RAM digit modulo sixteen. Negative changes, self-links and several simultaneous contributions to the same digit are legal. Modulo addition makes results independent of link ordering.

The sequence at a clock is deterministic. First execute the guest instructions and evaluate their watches against the immediate post-instruction states. Then apply links and filter outgoing masks at each group from the bottom up. A parent sees only bits its children forward. A write by a link becomes visible to guest instructions on the next clock. The host receives states after all committed route updates, together with the original surviving watch bits. A linked digit can therefore differ from its observed value at the instruction boundary. The host can change state between calls. Cap each invocation at the next known external input.

The semantics require private state, immutable ROMs and watch definitions, fixed links and no outside effects during a call. There is no asynchronous source of input within a speculative window. Multiple leaves can share one runtime within this sequential scheduler. Give it exclusive access to those mutable runtime caches. Keep the topology, input arrays and runtimes alive, and pass separate writable storage for ports and the result. Structural validation, allocation or a failed runtime query returns false without publishing partial port states or a new result. Speculative queries can still warm a runtime cache and change its counters.

A zero deadline returns immediately after validation, keeping state and clearing output hits. A positive window is required. The scheduler requests complete child results. A small window constrains speculative guest clocks, with the associated overhead of additional queries. It does not bound total host time across windows. A root consisting of a single leaf has no speculative sibling and uses its full deadline. Each call creates a private working copy and a snapshot layer per group depth. Enabling folding reserves one further checkpoint layer per depth. With $n$ leaves, $g$ units and depth $d$, scratch storage is linear in $g+n(d+1)$. Runtime plans and caller-owned topology are separate.

## Why the earliest boundary is exact

For each child, consider the earliest exported clock from its current state. Treat a quiet child as having infinite export time within this window. A leaf implements this contract through the event evaluator.

Assume all children implement the contract. Start the candidate span at the smaller of the window and the remaining budget. Query each child from the common window entry with the current span and reduce that span to its returned time. By induction over the children the candidate is the minimum of the original span and all child export times seen so far. A child that advanced farther than the final minimum must return to the saved window entry and execute again to the minimum. Replay includes any internal routes at that clock. Discard the entire superseded result, including its committed-route estimate. Children that ended exactly at the minimum already include all their simultaneous events.

This gives the group precisely the states and hit masks of a synchronous execution at that clock. No cross-child effect was possible earlier because each such route requires an exported event. Apply all links using the immutable incoming masks, then compute the surviving outward masks. A surviving bit gives the group's first export. With no surviving bit, repeat from the updated synchronous states. Each span has positive cost. Induction over windows and then over tree height proves the root contract, including hidden interactions, deadline ties and arbitrary host changes between calls.

Replaying a child may itself involve subtree replay. A very deep tree with poorly chosen windows can waste substantial work. The test reports both committed and attempted work.

## Folding a repeated private interaction

Set `fold` on a group to enable a Brent-style doubling schedule for cycle detection. Compare every architectural field of every descendant at the group's quiet boundaries. A single checkpoint is held for one comparison, then two, then four and so on. The comparison includes PC, registers, flags and all RAM digits. There is no hash-based acceptance. Old hit bits are consumed at the boundary. The next instruction depends only on the architectural states, ROMs and fixed routing rules.

Suppose the same state vector occurs at two such boundaries separated by $p$ guest clocks and $a$ routed updates. Every intervening outward mask was empty. Determinism gives the same instructions, ties, routing decisions and updated state after another $p$ clocks. Induction permits $k$ whole repetitions with $kp$ clocks and $ka$ updates. The engine takes $k$ as the integer quotient of the remaining deadline by $p$ and executes the residual interval normally. This proof remains valid when the segment contains many private interactions or when different return paths cost different numbers of clocks. The checkpoint belongs to this call. A later parent update or host edit starts a fresh comparison.

The optimization needs an actual recurrence of the whole observed state vector. A long joint period, a frequent outward event or a large state vector can erase any benefit. The optional mechanism is independent of the symbolic compiler's proofs about individual leaves.

## Reading the result

`elapsed` is the shared clock and `signals` counts ports with nonzero exported masks. `routes` counts committed link firings, including analytically repeated ones. `committed_queries` counts executed leaf queries retained in the answer. `folded` counts committed leaf clocks covered by repeated group segments. One omitted clock of a group with eight leaves contributes eight. Skipped parent repetitions accrue the whole leaf width once, avoiding a second credit for a child's own folds.

`queries`, `scalar`, `certified`, `windows`, `replays` and `folds` include attempted work, including superseded trials. The last three count group windows, child replay invocations and positive repetition jumps. The two leaf clock fields record ordinary and symbolic work inside executed leaf queries. With no replay or saturation, scalar plus certified plus folded equals elapsed times the number of leaves. Additional attempted leaf work can increase that sum. The runtime cache may select different execution paths on replay. Aggregate work and route counters saturate at the unsigned maximum. The `saturated` flag records any such overflow, including one in a discarded trial. The shared clock fits exactly within its caller-supplied deadline.

## Reproduce

Run from this directory with GCC and the accompanying runtime source.

```sh
gcc -std=c17 -O3 -Wall -Wextra -Wpedantic -Werror tree.c test_tree.c runtime.c -o /tmp/id4-tree
/tmp/id4-tree
gcc -std=c17 -O1 -g -Wall -Wextra -Wpedantic -Werror -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -no-pie tree.c test_tree.c runtime.c -o /tmp/id4-tree-check
ASAN_OPTIONS=detect_leaks=0 /tmp/id4-tree-check
```

The differential suite drives eight leaves through three group levels and edits state between calls. The independent scheduler reference advances every processor by one instruction in lockstep, evaluates the specific watches directly and applies the routing formulas without recursion or lookahead. It shares the scalar instruction model with the runtime. The 200 seeded trajectories and resumptions are repeated under five window sizes and three execution policies. Each policy checks 1,000 answers against 110,192 reference leaf steps, with 40 simultaneous export cases, 300 quiet calls containing private routes and 736 calls requiring replay. These counts include repeated budgets. Further checks exercise invalid topology, all 64 hit bits, canceling updates, a maximum deadline and saturating work counters.

## A distant alarm with active feedback

Two controllers increment a low digit, posting an event when they store an odd result. Each event increases the other controller's digit by one. From equal reset states both store on the fifth clock and repeat every five clocks. Each store takes an even digit to an odd one. Both links then fire and advance both digits back to even. No guest increment carries. The complete paired state repeats every forty clocks after the first store. The test independently replays that short orbit and checks 3,600 budget and window combinations. Both leaves use forced scalar execution for this experiment.

A third processor drives a twelve-digit counter and exports the first write of its highest digit. That requires $H=16^{11}$ increments. Two instructions initialize the machine. During the first $H-1$ increments each lower stage charges five clocks per visit including its return jump. On the decisive increment, eleven lower stages cost four instructions each. Three further instructions reach the store. The alarm clock is

$$
T=2+5\sum_{i=0}^{10}\left\lfloor\frac{H-1}{16^i}\right\rfloor+4\cdot11+3=93{,}824{,}992{,}236{,}874.
$$

The hidden pair first runs to twice that clock. The alarm forces replay from the saved pair state to exactly $T$. The root then applies one additional route. The logical number of link firings is twice the integer quotient of $T$ by five, plus one, giving 37,529,996,894,749. The measured result used 91 leaf queries including the speculative trial, with 47 retained. Group folding accounted for 187,649,984,473,520 committed leaf clocks. The test checks every state field, exported mask, computed time and route count just before, on and after the alarm and at the doubled horizon. The leaf alarm uses the symbolic runtime, with a bounded preflight before the large call.

## Scaling control

A separate trial disables group folding and compares depth-two pairs with a single flat group, checking both against synchronous stepping. Two hot leaves route frequent updates to each other. The remaining leaves emit at a later high-digit store. A 128-clock window bounds the lookahead. At 128 leaves, the sparse case exported 126 simultaneous signals on clock 1,367. The flat schedule used 35,074 leaf queries. Grouping reduced this to 2,002. Both delivered 546 internal updates. Scalar work rose slightly from 174,986 to 175,232 guest instructions through replay. With all 128 leaves exchanging frequent updates, grouping increased the query count from 52,480 to 54,016 over 2,048 clocks. These measurements count scheduler work. They do not establish a host-time speedup.
