# Nonlinear digit chains

This supplemental study was designed after the Weighted compiler freeze at `acfe566`. It exercises the frozen Weighted engine directly. Its six constructed cases, state generator and continuation gates are visible in [cases.js](cases.js) and [run.js](run.js). The separate selector experiments have their own protocols. This study measures exactness and work counts. It makes no host throughput claim.

Five of six programs reached both **2⁴⁰ completed rounds** and **2⁴⁸ guest clocks**. The sixth produced the right state through 2²⁴ rounds. Its growing rule workload triggered the study's continuation limit. The large requested targets on that program remain untested.

## Machine

Each image repeats a 128-byte tile twice at a rotated address, with sixteen shuffled RAM stages. A stage loads its own digit, XORs it with R3, adds or subtracts an odd R1 or R2, then stores it. One conditional instruction selects the continuation path. A taken JZ or JC jumps from slot four to slot seven, where a NOP advances to the next stage. A fallthrough at slot five jumps back eight bytes along an exit ladder. The first ladder rung jumps back five bytes to the original PC. The terminal stage always exits. The tile's minimal byte period is 128 and every complete traversal also returns the full PC exactly.

Sixteen private store watchers drive zero-valued XOR wires, each targeting the digit just stored. These preserve RAM and count visits independently for each stage. All publication masks are zero. The compiler receives the image, watches, wires and processor state. It receives no stage description.

## Period and nonlinearity

The transition of a digit is `f(x) = ((x XOR m) ± k) mod 16`. Each selected table is traversed exhaustively from its starting digit. The test requires all sixteen distinct values followed by a return to the start. Each table must violate both affine identities on at least one pair of digits.

* Over four binary coordinates the identity is `f(x XOR y) = f(x) XOR f(y) XOR f(0)`.
* Over integers modulo sixteen it is `f(x + y) = f(x) + f(y) − f(0)` with both sides reduced modulo sixteen.

The recorded counts give the number of failures over all 256 ordered pairs per identity per table. These tests concern the native bit and modular coordinates. A complete local cycle still admits a relabeling by its orbit position. The frequency and ordering of continuation events both affect how much work the compiler performs.

A JZ stage emits one event per local cycle because exactly one transition produces zero. A JC stage adds R1 and emits exactly R1 events per cycle because the pre-add operands visit all sixteen values and exactly R1 additions overflow. The event count is odd in every case.

For the first digit, the smallest return is sixteen rounds and the number of events in that return is odd. Suppose the first j digits have smallest simultaneous return P and send an odd number h of events to digit j+1 in those P rounds. Any simultaneous return including the new digit takes a multiple of P rounds. For the new digit to return after q such blocks, sixteen must divide qh. The least q is sixteen. Over those sixteen blocks the new digit makes h full local cycles, emitting an odd number of events when it has a successor. Induction proves a **minimum RAM period of 16¹⁶ = 2⁶⁴ complete rounds**. R0 and flags can have a transient at initialization. The explicit period claim concerns RAM at return boundaries.

## Independent calculation

[oracle.js](oracle.js) tabulates every local state, arithmetic flags, and the cumulative number of emitted events for visits zero through sixteen. For V visits write V = 16q + r. The total event count is q times the full table count plus prefix r. That gives the next stage's visit count. Its terminal digit follows from r. Comparing visit vectors at N and N−1 identifies the last store, which determines R0 and flags. The upper register digits and entry PC are preserved.

The first visited stage costs six clocks including its ladder jump. Each extra stage adds six forward instructions and one more ladder rung. If V₀ = N and V₁ through V₁₅ are the subsequent visit totals, cumulative clocks equal

```text
6 V₀ + 7 (V₁ + V₂ + … + V₁₅).
```

Every traversal consumes six through 111 clocks. The reference uses exact BigInt arithmetic to sum costs and binary search for the largest affordable N. A deadline inside a traversal uses the older dense instruction engine for at most 110 residual clocks. This dense engine is also the independent check on the local tables and short executions. The large complete-round results use the local automata alone.

## Results and limits

These are deterministic post-freeze cases. The first pass stopped after a query with over 4,096 rule builds plus applications, or a saturation handoff. Five cases crossed that work gate. We retained [the first pass](pilot.json), then repeated the same six inputs with the continuation gate raised to 262,144. [The extended pass](results.json) records the entire sequence. Both gates are checked after the query completes, so the final work count may exceed the gate. The audit requires the extended trial lists to reproduce every field recorded by the pilot. The pilot stopped at the gate on case 0 before serializing its optional final state and counts. The extension writes those extra fields, which the audit compares directly with the reference.

| Case | JC stages, zero based | Events per JC cycle | Pilot last target | Clocks for 2⁴⁰ rounds | Completed rounds at 2⁴⁸ clocks | Partial clocks |
|---|---|---:|---|---:|---:|---:|
| 0 | 0 | 3 | 2⁴⁰ rounds | 8,136,386,045,541 | 38,037,159,014,953 | 8 |
| 1 | 2 | 5 | 2³² rounds | 7,118,192,465,242 | 43,478,033,409,850 | 5 |
| 2 | 0, 4 | 3 | 2²⁸ rounds | 8,136,433,021,750 | 38,036,939,405,037 | 0 |
| 3 | 1, 5, 9, 13 | 3 | 2²⁸ rounds | 7,174,316,307,387 | 43,137,909,810,688 | 1 |
| 4 | All fifteen | 3 | 2¹⁶ rounds | Untested | Untested | Untested |
| 5 | None | N/A | 2⁴⁸ clocks | 7,110,175,192,951 | 43,527,058,254,225 | 1 |

The extended run for case 4 reached **16,777,216 rounds in 127,764,965 guest clocks**. It built 192,505 rules and applied 748,032 rules. The 940,537 combined operations exceeded the gate. The expensive case demonstrates the effect of dense propagation through many levels on this implementation.

The five completed profiles used 639 through 623,994 compiled guest clocks for their final 2⁴⁸-clock requests. The remaining clocks came from guarded rule reuse. No complete periodic state fold occurred. Each long query reused the plan built by its preceding probes. Those deadlines exercised twelve or thirteen distinct digit positions for the selected starts. Separate short tests force all sixteen propagation depths. The period proof covers a substantially longer interval than the tested queries.

## Reproduction

Run `make check` here with Node.js. The two passes run on fresh plans, regenerate their records in memory and compare them byte for byte. No timing thresholds enter the tests. To inspect fresh records on standard output, run `node run.js --pilot` or `node run.js`.

The extended pass compares 6,196 compiler replies, including 5,946 whole-prefix dense comparisons. Each completed case checks the clock before, at and after each of three adjacent round boundaries near 2¹⁶, 2³² and 2⁴⁰ rounds. Each reply must agree on elapsed clocks, counts, hits, all 92 state bits and work conservation. The code checks round and partial accounting for queries that stay in Weighted. [audit.js](audit.js) separately runs all 1,536 stage and digit combinations through dense execution, checking values, flags, branch destinations, stores and untouched upper stages. The pilot and extended samples overlap and must not be added together as independent evidence.
