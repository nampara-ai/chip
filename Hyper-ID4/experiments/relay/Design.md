# Restoring the earlier selector

[Steward results](../steward/bench/README.md) · [Selector](../context/web/policy.js) · [Relay](web/relay.js) · [Test protocol](bench/Protocol.md)

## Hypothesis

Steward's price model selected direct execution for all 32 of its disagreements with the faster forced treatment on eighty known episodes. Its 512-return, sixteen-call group took 187.424 ms. Forced graph execution in the same comparison took 8.029 ms. Weave's routing decisions agreed with the retrospective first choice on all eighty known cases. This is selection evidence. It makes the original eighty examples a development set.

The follow-up restores the frozen Context policy used by Weave, including its earlier price estimates and its use of realized progress for updating credit. The two [Steward](../steward/README.md) execution engines, projected-state proof, history admission, backoff and eviction are unchanged. The hypothesis is that the old selector can reduce aggregate response time on a fresh set under the same announced-use and horizon schedule. A positive result would be evidence for these generated workload families. The earlier training labels came from a different implementation of direct execution. Their transfer to new workloads is an empirical question.

## Why switching preserves answers

For an ordinary request on one prepared board, let h be the remaining predicted calls, M the estimated cost of a graph call, P the estimated build cost and C the credit for prior direct execution. The policy estimates direct cost D from the budget and return price, then compares C + h times max(0, D − M) with P. Positive predicted savings and either resident tables or sufficient credit select the graph. For a direct result the credited amount uses the actual elapsed clocks or actual completed returns. Zero-budget calls add no credit. Each ordinary call consumes one announced use, and the planning horizon stays at least one. The table predictor groups by entry PC and upper registers, with eight recent keys. BigInt calls request the graph directly and leave this ordinary predictor unchanged.

Both routes receive the same validated input. The [digital endpoint proof](../steward/Proof.md) establishes the state, counters, elapsed clocks, return position and public stop for either completed route. Assume the start of request j equals the specified input. Whichever route succeeds returns the same architectural answer. Applying the same host edit to that answer gives the same input for j + 1. Induction covers a sequence of host edits depending on earlier architectural answers. The work receipts and host timing may differ. Hosts using them as inputs or observing unmodeled intermediate signals fall outside this equivalence. Existing cut, capacity and refusal rules still apply.

## Frozen controls

* The method check uses all 36 training specifications with two uses settings and mixed clock and return targets. It compares decisions with Weave, endpoint fields with the selected execution and forced graph receipts with Steward.
* The C check regenerates the 35,904 earlier requests from committed inputs and runs Relay. It supplies those actual outputs to the unchanged optimized and sanitized [C17 verifier](../steward/native/verify.c). Each build must reproduce the prior check totals.
* The [two burst panels](bench/Protocol.md) use synthetic readings during development. After the freeze, record the first draw and compare both automatic policies and both forced routes. The fresh comparison is primary.
* After both burst measurements, repeat the original forty episodes and the eight churn episodes on the same logical CPU. The [driver adapter](tests/episodes.py) changes import paths in the frozen Steward recorder. The steward column in this supplementary record denotes Relay. The other treatments, schedule, warmup, eight measured blocks, host edits, work checks and mutation controls are unchanged. Compare the sums of episode medians to forced and automatic Weave. The previous study contains a separate heap and attribution analysis.

Use output correctness and instrument consistency as verification criteria. Retain regressions and avoid latency thresholds.
