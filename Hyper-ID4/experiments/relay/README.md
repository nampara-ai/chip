# Hyper-ID4 Relay

[Use the compiler](API.md) · [Design](Design.md) · [Exactness proof](../steward/Proof.md) · [Routing study](bench/README.md) · [Frozen Steward](https://github.com/nampara-ai/chip/tree/83eeda9d3d3035f2d42ad19ec55f99cc776d0406/Hyper-ID4/experiments/steward)

Relay uses the [earlier chooser](../context/web/policy.js) from Weave with Steward's direct evaluator and graph. The compiler can prove that some RAM digits remain untouched and let all assignments of those digits share one execution history. It restores each caller's values before returning. The graph scores recent reuse, protects donor paths, bypasses costly admissions and defers searches after misses.

## Findings

On eight freshly drawn programs, the earlier chooser selected the faster forced route in 76 of 80 episodes. Steward's selector got 56. Across the 80 episodes, the sum of median times fell from 148.786 ms to 36.151 ms, a 4.12× aggregate speedup. The median paired ratio was 1.017×. Avoiding a small number of costly decisions accounted for most of the gain. All four remaining wrong first choices occurred with sixteen requests of eight returns each.

On the original 40-episode schedule, Relay took 29.404 ms against Weave auto's 43.103 ms, with 29 paired wins. Persistent RAM edits improved by 2.04×. Long intervals with active edits cost 14.4% more. The [capacity study](../steward/lab/README.md) also shows cases where the adaptive graph policy discards useful work and increases reconstruction. The compiler exposes independent graph and projection controls.

The [initial experiment](../steward/bench/README.md) exposed a severe medium-budget regression. Its results and compiler are preserved. We used its earlier cases to choose the routing change. Relay's local freeze 7f2c94d corresponds to [ef8883f](https://github.com/nampara-ai/chip/commit/ef8883f6388ca93f017d5e94c52f2faa9671c0bc) on GitHub. The [new draw](bench/draw.json) followed that freeze. The experiments concern exact digital execution at requested boundaries. They measure end-to-end host time for the specified schedules.

## Reproduce

Use Node 24, Python 3.10 or newer, GCC with ASan and UBSan, GNU Make, coreutils and Linux taskset. Run from this directory.

| Command | Purpose |
| --- | --- |
| make verify | Check the parent, frozen compiler and evidence manifests |
| make replay | Replay all three timed panels with their recorded measurements, mixed-policy tests and 35,904 prior requests against the C reference |
| make -f Makefile -f tests/Unroll.mk full | Also run every guest tick of the two finite burst panels through the reference in both builds, check the SDK sample and reproduce the additional group analysis |
| make race CPU=3 | Collect new timings on an available logical CPU under the build directory |

Keep timing runs separate from CPU-intensive checks. The [SDK](API.md) describes the import path, manual overrides, work fields and stopping contract. The paper trail includes [the compiler freeze](FROZEN.sha256) and [the evidence hashes](EVIDENCE.sha256).
