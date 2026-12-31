# Shared execution control

This supplemental diagnostic reuses the entire second selector workload, including order, seeds and deadlines. It follows inspection of the second results. Keep the primary outcome.

The forced controls in the second experiment use the original engine module. That gives its implementation additional runtime warmup. Here both selectors and the two controls invoke a single copy of the frozen engine, via identical wrappers that bind the appropriate factory for the synchronous duration of plan construction. The engine captures the resulting selector per plan. Module substitution is private to a single-threaded test process. The frozen trial code is loaded from the recorded file with its final invocation replaced by an export. The harness executes the same schedule, generator, measurement, validation and scoring functions.

Run three sequential new Node processes pinned to the same CPU. Retain all three. Report the same aggregate ratio and its breakdown on identical and changed routes. No replacement runs or adjustment to the primary statistic. Each process must match every existing decision, endpoint, work digest, input, schedule and method. Retain all timestamp offsets, host data and the digest of the complete reconstructed ledger. Fail if substituting these offsets in the existing ledger produces any difference from the new one. Check all three via the original scorer and replay the shared paths.

This is a repeatability and implementation-sharing check. Shared runtime optimization can itself change call-site behavior. Session order, scheduling, machine load, compilation and collection remain uncontrolled. Neither a stable effect nor its mechanism follows from three repetitions.
