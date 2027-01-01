# Experimental protocol

The parent is [Strata](https://github.com/nampara-ai/chip/commit/f3bf18c1838701325de85dbfd42815ffe2d65e3c), tree 6e4b8348e1b7d7df3dc6fc470a7042b72f2ce511. Verify the parent manifests and run its full release replay. Keep all new source, tests and data under Helix. The repository overview may link to the release.

## Order of operations

1. Develop on the known Strata panels and the public development key. Require the deterministic suites to pass. No performance cutoff can make a correctness check pass or fail.
2. Freeze the engine, checker, selectors, test instruments, scoring rules, SDK and build instructions in FROZEN.sha256. Include the parent manifests. Publish the Git tree and verify its identity.
3. Generate sixteen fresh random bytes from the OS and save lowercase hexadecimal in evidence/SEED. The developers know the generators. The held-out cases are determined by this seed. Keep all rows, failed cases, declines and losses. Publish any correction separately with a new freeze and seed if semantics require revision.
4. Run the [timing experiment](sdk/Timing.md) three times in fresh processes on the same pinned logical CPU using one OpenMP thread. Retain the first process as primary. Run the additional varying-deadline panel once on the same CPU. Schedule these measurements sequentially without other laboratory jobs. Preserve raw times, including losing comparisons. A repeat is another run of the same inputs.
5. Generate the 96-system [feedback campaign](sdk/Campaign.md). Replay the fixed tests and verification instruments. A separately tasked evaluator may design an additional family using the public SDK after this freeze. Publish that design and its checker before drawing a separate seed. Release all observations with a manifest.

## Fixed tests

The original twelve unresolved systems in Strata's [transfer panel](../strata/transfer/Protocol.md) are development regressions. The legacy target reuses its exact generator, literal reference, invariants and exercise function. It binds its public plan interface to Helix, redirects hierarchy and certificate requests to the new feedback backend and requires the original unmodified Strata hierarchy to decline every one of those origins. Both reset and edited origins must compile. Compare the original graph and observation digests and all endpoint observations. Also run each origin through a new large endpoint of two raised to 250 plus its absolute time and graph index. Compare both the compiled and automatic paths to Strata's separate full dynamic recurrence and check the original invariants.

The prior target reuses the Strata timing generator and recorded long deadlines. It checks the reference product's digest, then compares complete state objects. The native anchor and compiled feedback routes must match, as must three consecutive automatic requests, changes to the requested horizon and a shifted origin with an edited digit. This is a known-input examination of the prior selector failure. No speed claim is derived from it.

The fixed unit tests exercise affine maps, nonlinear residue orbits, counter origins, simultaneous deliveries, time bounds, declined laws, stale profiles, explicit certificates and input validation. The [mutation experiment](sdk/Sensitivity.md) runs original and deliberately changed copies. Source changes take place in a temporary directory. The first development miss and subsequent strengthening of its instrument are disclosed there.

## Varying deadlines

The [sequence driver](lab/sequence.js) uses the generator and invariants from the frozen Strata transfer checker before its exercise function. Take its twelve feedback indices with the seed formed by prepending variable/ to the fresh seed. This is an additional draw from a known family. Each of eight requests has a fresh absolute origin above two raised to 117, a different high-digit initialization and an independently selected relative duration from 400,000 through 1,199,999 ticks. The seed, graph index and request index determine an unsigned big-endian word via SHA-256 of their compact JSON array. Reduce modulo 800,000 to generate the duration offset. This admits slight modulo bias. Initial phases and low digit residues are shared. Reusing a previous complete endpoint would be incorrect.

Time four methods in a rotating order, starting with an unrecorded warmup session followed by seven fresh sessions per method. Every recorded session compiles the plan and pays for all eight requests. The automatic policies receive the intended use count. Forced orbit is the native full dynamic recurrence under the Helix frontend. Forced feedback includes discovery and any declared fallback. The reference uses Strata recurrence plus a 347-tick literal suffix, queue-independent pulse and payload identities, and a direct native calendar comparison on the first duration per graph. Compare each complete state and null hit and check inputs for mutation.

Take the median elapsed nanoseconds of seven sessions for each method and graph. Divide the reference by the candidate, then take the geometric mean over all twelve graphs. Report all wins and losses. The primary sequence metric auto compares Strata to Helix. compiled compares orbit to feedback. forced compares feedback to Helix. recurrent compares orbit to Helix. The ledger checker reruns the four methods, validates deterministic inputs and outcomes, checks the measurements and recomputes the ratios. It rejects six deliberate corruptions.

## Reproduction

Run `make parent` for the full predecessor checks. Run `make replay` for the release manifests, known regressions, fixed tests, deterministic draws and measurement ledger validation. Run `make measure CPU=3` with an available CPU number to produce new measurements under the build directory. Run the optional supplemental release commands as documented in the results. All timings are physical observations from a single host, with host variability and shared infrastructure. The arithmetic claims are conditional on the stated semantics and available resources.
