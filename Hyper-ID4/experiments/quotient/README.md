# Hyper-ID4 Quotient

[Offline lab](app/Quotient.html) · [SDK](API.md) · [Proof](Proof.md) · [Evaluation plan](Protocol.md) · [Latencies](bench/README.md) · [Parent](../context/README.md)

Quotient compiles decisions about earlier RAM digits. It keeps every bit of their data. This lets a later stage refer to a large number of possible inputs with a small executable table. The first study compressed 1,959,680 concrete local positions into 30,464 proved leaves, a factor of 64.33 by row count. The compiler interned 26,144 distinct actions across the profiles.

**Why that distinction matters.** In one fresh program two low digits passed the same test and triggered the same transfers. The next stage activated ten rounds later from one value and three rounds later from the other. Merging the two machine states would have changed the future clock trace. The compiler reused the decision and carried both exact values through their respective executions. Try the [interactive example](app/README.md) to see the effect of changing one live bit and one overwritten bit.

## How it works

The [compiler](web/quotient.js) specializes a first return to a single digital ID4's PC and invariant registers. It partitions earlier digits on observed loads, predicates and wire payloads. A terminal action can transform an earlier digit by a function of its own input. Identical actions share storage. A later simultaneous SET can erase an earlier payload while both firings contribute to counters.

[Independent streams](web/stream.js) compute local visit counts and the exact clock cost up to the next interaction. At that interaction the engine routes the actual RAM through the proved diagram. A repeated full architectural state at an interaction boundary licenses whole laps, including exact wire totals. The remaining independent prefix costs at most seventeen clock inversion probes. An instruction-level suffix handles mid-round deadlines and public stops. The [proof](Proof.md) states the invariants, integer bounds and resource limits.

## Frozen evaluation

The unchanged [Context parent](https://github.com/nampara-ai/chip/tree/307e3edcb0f516dbb9522926a5c2052d3cc32a90) has Git tree `063a07924aff297c8d12e0b71137ae9de320d094`. Local commit `b0be2d4ca57932dfe251586abb934363787c020b` froze the engine, dependencies, protocols, generators and scoring code in [FROZEN.sha256](FROZEN.sha256) before two fresh draws. Development used known images and zero seeds. The [uniqueness check](tests/unique.json) compares the 48 new ROMs with each other and 164 earlier images. These are internal holdouts within declared families. The eight historical controls remain separate.

| Study | ROMs | Endpoint checks | Wide calls | Outcome |
| --- | ---: | ---: | ---: | --- |
| [New variable handoffs](lab/README.md) | 24 | 2,016 | 1,440 | Passed |
| [Earlier refusals](lab/README.md) | 8 | 672 | 480 | Passed |
| [Large products](stress/README.md) | 24 | 3,122 | 1,056 | Passed |
| Total | 56 | 5,810 | 2,976 | Passed |

Forced Context reached its handoff limit on these cases. Forced Quotient matched all 5,138 fresh replies and 672 historical replies. Checks cover elapsed clocks, all architectural fields, return and partial position, delivery totals and public bits. The first study includes 104 endpoints at or beyond 10^100 elapsed clocks. Its Python reference shares pulse-counting principles with the compiler. The second study uses direct scalar orbit enumeration. Both validation protocols preserve their seeds and results.

Twelve stress images admit **437,893,890,380,859,375** incoming terminal vectors across possible starting RAM. One uses 272 proof rows across all sixteen stages. The product counts possible inputs. Measured quiet stress periods range from 32 to 159 rounds. In a separate four-gate family one trajectory visited all 225 terminal combinations.

The supplemental [C17 verifier](native/README.md) reconstructed the first study's local input domains and evaluated the exported diagrams against scalar instructions. Release and sanitizer runs agreed across 42,645,284 ticks. It also checked 2,996 windows, including 2,021 with wide starting positions. [Deliberate compiler edits](tests/faults.js) produced wrong observable answers for all 21 targeted variants. An extra lap-cost corruption triggered the completeness check. The clean and equivalent builds each passed 3,790 replies. The earlier [development tests](tests/check.js) cover 768 programs and [map checks](tests/maps.js) cover 56,000 terminal inputs.

## Cost and limits

On a separate panel of sixteen known boards, the sum of [nine-call plan medians](bench/README.md) fell from 953.687 ms to 218.978 ms on one pinned AMD EPYC logical CPU. Quotient won 15 of 16 paired totals. The summed speedup was 4.36× with setup, RAM edits and restoration included. The first query with setup improved 6.46×. Warm second queries improved 2.67× in aggregate. All four warm public cases favored Context. Editing the terminal digit cost 4.69× as much and restoring the original input cost 4.95× as much. These are exact-state query timings. Native throughput and physical transistor fidelity remain outside this experiment.

The trajectory index holds one starting state per specialization. Replacing that state costs reconstruction. A useful next test is bounded sharing of matching full-state suffixes across edits, with memory and cold-query latency charged. Correlated inputs can inflate the domain cover. Programs that observe many distinct payloads or repeatedly interact can still exhaust the row or index budgets. A forced refusal is part of the interface. The automatic route retains the parent selector and fallback.

## Replay

Run from this directory with Node 24, Python 3, GNU Make, GNU coreutils and GCC with ASan and UBSan. The offline browser checks use Python Playwright with Chromium. Set HYPER_ID4_BROWSER for an alternate Chromium executable.

| Command | Scope |
| --- | --- |
| make verify | Frozen dependencies, parent and [evidence](EVIDENCE.sha256) digests |
| make check | Both draws, software controls, SDK, C17 checks, recorded timing replay and deterministic lab rebuild |
| make replay | All checks plus the browser at seven widths and an injected scalar error |
| make parent | Full Context replay |
| make race | New pinned timing sample under the build directory. Set CPU to an available logical core if desired. |

A replay checks recorded answers and measured work independently of timing noise. Fresh timings have no pass threshold.
