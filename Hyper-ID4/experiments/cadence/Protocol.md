# Cadence experiment protocol

The target is Chronicle's specialized host scheduler on Foundry parcel-sorter applications. The primary endpoint and generator are fixed in [Timing](sdk/Timing.md). Preserve the entire implementation, laboratory, tests, proof notes and upstream dependencies with a public Git commit before generating a random 128-bit seed. The seed expands to fresh configurations within designed families. The five historical panels, default tests and any development draws remain controls.

The experiment asks two questions.

1. Across 32 new irregular schedules with varying states and gate changes, does the geometric mean of the per-schedule median paired Chronicle time divided by Cadence time exceed one? Retain all samples and schedules. Report short calls, watches, first use, strata and the five original panels separately.
2. When stock can support sustained service, how much does analytical projection add within the same native implementation? Use the secondary three-way experiment below.

Reject incorrect answers, unexpected resource failures or invalid ledgers. Record any failure before amending a freeze. A failed holdout then becomes development material. Publish changes and draw a fresh seed for new claims. Timing never gates correctness.

## Order of operations

Use Linux, Node 24, GCC, GNU Make, Python 3 and a single allowed timing CPU. From this directory run the following after publishing the freeze.

```sh
make frozen
mkdir -p evidence
python3 -c 'import secrets; print(secrets.token_hex(16),file=open("evidence/SEED","x"))'
time make -B native
make draw
make measure CPU=3
```

Choose a permitted CPU if CPU 3 is unavailable. Capture the external rebuild wall time and binary size separately. The release ledgers come from the build directory. Copy its blind, race and scale JSON files into evidence and validate with `make check`. Keep the compiler frozen through all publication steps. The evidence manifest then permits `make replay` from a clean tree. Fresh timing runs write to the build directory.

## Correctness panels

The [public campaign](sdk/Validation.md) draws 512 configurations plus directed checks. The quiet and single-supplier tests each receive 128 draws plus their arithmetic and endpoint controls. Force 16,000 candidate schedules through the rotation guard and 4,096 through the separation guard. Count refusals as refusals. Compare every admitted case in each of the four observation modes against an ordered pulse calendar. The rotation generator indexes a SHA-256 digest cyclically, which creates correlations in some of its draws. These are coverage exercises. The timing generator uses a separate stream. The sparse suite also enumerates close-pair counts and uses a periodic oracle for large public advances. Include [native sanitizer and mutation checks](sdk/Audit.md), all guest row traces and source-binding checks. No timing comparison uses a sanitizer build.

## Secondary controlled comparison

In `lab/scale.js` generate sixteen single-cell configurations by reducing successive SHA-256 digests of the seed, domain, case and ordinal. Draw two to seven lanes and service period d from 31 through 47. With m lanes and K equal to md, feed periods start at the integer part of 0.4K and span that many integer choices. Even cases begin full with capacities up to 65,535. Odd cases start empty with capacities up to 255 and a service before every first arrival. These force startup work. Each request covers 32,768 services plus a possible last service depending on phase. This distribution deliberately targets the rotation hypothesis. It contributes zero weight to the primary endpoint.

Use Chronicle, Cadence with `projection:false` and normal Cadence, in that column order. The second mode retains the identical native kernel, recurrence cache, input checks and work accounting. It disables all four closed-form routes and their prefix probes. Compare each warm-up and measured result to frozen Foundry. Warm each engine once. Time a single public advance from the same state per engine in each of twelve triples. Cycle through all six orders twice. Report medians of twelve paired ratios and equal-weight geometric means including any cases using recurrence or windows alone. This measures the net effect of enabling projection, including its overhead. Cross-language ratios additionally include runtime differences.

Also check a duration of $2^{256}$ plus a random 24-bit offset from the same state. Use the independently computed Foundry result at the timing horizon as a prefix. For each lane, explicitly simulate through the instant before its first assigned service, require full stock there, then simulate one entire local feed/rotation period and require return to full stock. Simulate the remainder after multiplying the period rewards. The local period is below 100,000 ticks for this distribution. Every feed period is below K so stock stays available by induction. The reference counts even disabled pulses, carries the bus and charges each summary, dispatch and adjustment. Its proof is in [Validation](sdk/Validation.md). Compare the result and the logical charges both in one call and with a cut at one third. Record one observed Cadence latency per long query. No comparative speed is assigned to an unrun baseline.

## Interpretation

This release evaluates periodic sources with arbitrary relative phases, gates and initial stock. External events arrive at explicit edit boundaries. No measurement extrapolates to an unrestricted workload distribution, electrical simulation, a processor clock frequency or the browser. Logical work counts describe the selected Foundry lowering. Host measurements include the cost of computing these counts. Phase thresholds and memory limits are implementation choices.
