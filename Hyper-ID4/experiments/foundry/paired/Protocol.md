# Paired C supplement

This supplement was designed after seeing separate-run timing variation in the primary experiment. It changes no Foundry code. It reuses the known Chronicle stress program and the two existing same-phase panels. It makes a narrow comparison of warm C queries. Both methods assume a valid input guard and sufficient memory. The Chronicle C function assumes the exact source family. The timed Foundry C function receives a previously verified plan.

Compile both into one process with GCC, C17, native targeting and O3. Pin to the same core. The specialized host is the frozen Chronicle control routine included directly with a renamed entry point. Use its own initialization and power table. Charge the native Foundry load and first query separately. Neither setup number includes generating the ROM, proof construction or checker work. The two setup paths differ in scope.

For each panel, evaluate 128 queries, once for warm-up and 24 times in alternating order, recording every timed batch. Include moving the current RAM word into each method, conversion to and from the packet for Foundry and storing each returned state for comparison. Both methods deliver a complete packed ID4 state. Warm within-process throughput is the target. Each distinct query must agree with a separate ordinary JIT execution with zero exact cycles and rounds. Replay the saved output digests with both JS interfaces. Report both medians per query, the median of paired batch ratios and the number of batches won by Foundry. No timing threshold decides correctness. These correlated repetitions on one selected executable provide no population-level inference.

## Exploratory cache diagnostic

The primary run showed slower rotating phases in two fresh programs. After seeing this effect, rerun the variable and rotating panels at capacities one, four and eight and then repeat the rotating batch. Check all results against the primary JIT digest. Record the last batch's evictions and matrix materializations and the final private native storage. This is a post hoc deterministic diagnostic. It measures work counts and allocation size. It makes no latency or automatic policy claim.
