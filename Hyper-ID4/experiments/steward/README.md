# Hyper-ID4 Steward

[SDK](API.md) · [Proof](Proof.md) · [Freeze protocol](Protocol.md) · [Fresh ROMs](lab/README.md) · [Timing](bench/README.md) · [Controls](tests/README.md)

Steward studies four decisions in [Weave](../weave/README.md). It decides when to retain a starting history, when to search other histories for a shared future, which unpinned path to evict and when to run the scalar processor. Each decision preserves the digital state and counter contract. Host edits occur at request boundaries.

The compiler can also prove that some RAM digits remain untouched during an entire execution. It stores one canonical history for all combinations of those digits and restores the actual caller values at every deadline. This works at intermediate instructions and at publication. Each unused four-bit digit multiplies the size of the represented family by sixteen. The technique depends on the certified instruction and observation paths.

## Findings

* Default Steward answered all requests on the fresh panel. Across three configurations, 35,904 responses on 32 newly sampled ROMs agreed with Python and optimized and sanitized C17 reference execution. The first draw followed local freeze 70bd339, published as [ea06684](https://github.com/nampara-ai/chip/commit/ea06684c22daa6b45efe74ff0637e9597d10d053). The Git trees match.
* Across forty known interactive episodes, Steward consumed 27.682 ms against Weave auto's 41.471 ms. The strongest gains came from direct execution of very short requests and projection of persistent RAM. Two tracks regressed. Across 48 retained plans the median JavaScript heap delta fell 25.9%.
* On an additional churn schedule, all 24 previously hot inputs survived the intervening edits. On tightly constrained fresh programs, adaptive retention and search added construction work even with projection enabled. The capacity analysis documents this failure mode.
* The medium-budget routing test exposed a serious cost prediction error. Steward took 341.017 ms against Weave auto's 90.128 ms. Its first route agreed with the faster forced strategy on 48 of 80 episodes. Use the explicit scalar and steward policies for controlled comparisons. Every measured response matched its independent endpoint.

The original implementation, calibration and measurements remain frozen. See the [study report](bench/README.md) for the conditional effects, timing scope, host and matching procedure. The online policy has no program names, expected results, benchmark addresses or known periods.

## Reproduction

Use Node 24, Python 3, GNU Make, GCC with ASan and UBSan, coreutils and Linux taskset. Parent browser replay needs Python Playwright and Chromium. Set HYPER_ID4_BROWSER to a local compatible executable if needed.

| Command | Check |
| --- | --- |
| make verify | Frozen parent, compiler and evidence manifests |
| make check | Cost model reconstruction, SDK example, development tests, new ROM replay, C builds and timing audit |
| make replay | Include the complete Weave replay with its offline browser controls |
| make -f Makefile -f lab/Analysis.mk sensitivity | Additional capacity study on the same held-out programs |
| make race CPU=3 | New timings under the build directory, with an available logical CPU |
| make calibrate CPU=3 | Separate training samples and fitted table under the build directory |

Run timed panels separately from CPU-intensive checks. The archive carries the raw ledgers and the [evidence manifest](EVIDENCE.sha256).
