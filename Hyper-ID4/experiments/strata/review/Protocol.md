# Release audits

These additional audits followed the compiler freeze. The main and depth comparisons retain the [original definitions](../Protocol.md). Descriptive breakdowns in this directory are exploratory. No observed execution enters compiler construction.

## Replication and accounting

[replicas.py](replicas.py) checks the three host records and seeds for equality, then compares each deterministic row including graph and answer digests, guest counts, skipped work and watch observations. It reports the three sets of win counts and geometric means. The separately frozen Python reviewer recomputes each from the original nanosecond samples. The release script calls that reviewer on every ledger. The relative tolerance of six parts in ten billion covers rounding to ten significant digits. It applies to statistical summaries. All machine comparisons require exact integer and structural equality.

For each depth and route the audit recomputes the geometric mean of graph medians. It forms the faster native control separately on each graph, computes the ratios to both warm hierarchy and fresh automatic execution, and reports wins and ranges. For the application and feedback panels it reports the latency of each route and which forced strategy won per graph. The fixed strategy comparison excludes the automatic selector itself. The chronology of requests remains part of a session. Ratios of median elapsed times represent complete sessions where the experiment times a sequence.

The transfer ledger receives separate bookkeeping checks. The reviewer verifies distinct graph digests, build labels, requested depth, required and optional coverage, zero failures, route counts from each build decision, and total observations and comparisons. Re-executing the independent test must regenerate the ledger byte for byte. All evidence including the seeds is bound by the release manifest.

## Testing the checks

[sensitivity.py](sensitivity.py) creates a temporary copy of the audited project sources, links the frozen prerequisites and runs the native, selector and hierarchy suites successfully first. It changes exactly one source expression per trial. Each modified native binary receives a clean build. The next trial restores the original source. The JavaScript mutations run with a clean native build. The restored suites must pass again. A compiler failure, timeout, unexpected diagnostic or surviving change fails the audit. The original release sources remain untouched.

| Suite | Perturbations |
| --- | --- |
| Native | Add one guest instruction, remove the full transition condition, double delivery counts, drop repeated call charges, zero the return origin |
| Selector | Ignore the bus guard, add a copy to reused wire counts, zero the wide anchor |
| Hierarchy | Include the next tick in a channel count, discard selector phase, add a lap to round totals, raise the period map one extra power, displace a selected pulse |

The first twelve trials triggered assertions. The last triggered the runtime ordinal invariant. This measures sensitivity to these chosen faults. Related errors in shared primitives could survive a consistency check. The transfer test uses its own literal transition and full-state recurrence, an independent pulse count identity and a payload conservation identity. The depth test uses independent single-digit dynamics. These additional comparisons cover specified input families.

The [release command](../Release.mk) runs all of these checks. The original timing samples are kept intact. Re-measurements go to the build directory.
