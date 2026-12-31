# Hyper-ID4 Projection

[Interactive simulation](app/Projection.html) · [App guide](app/README.md) · [Compiler API](API.md) · [Derivation](Proof.md) · [Independent ROMs](lab/README.md) · [Paired timings](bench/README.md) · [Native deployment](native/README.md)

Projection compiles a synchronized network of Hyper-ID4 processors into a smaller recurring computation. The compiler discovers a shared instruction interval, follows every branch through each internal clock, resolves simultaneous transfers and determines which values must survive to predict another interval. It derives a bound on how much history will regenerate the remaining fields. The same analysis produces portable JavaScript and ahead-of-time C17.

The experiment starts from [the published Dispatch tree](https://github.com/nampara-ai/chip/tree/2d8c5cb9ef1bc418283bae40db975ebe674ce5f8). The local parent 9ef4f09 and its published counterpart share tree 62eca60aae9ecfbb6e97425e01dc6a4397aef71f. This directory contains the extension. The earlier compiler remains available as the reference and fallback.

[![Interactive execution counters and the discovered 64-bit repeat key](app/Projection.png)](app/Projection.html)

## Try the experiment

Open [Projection.html](app/Projection.html) in a browser with JavaScript enabled. It contains the simulator, both compilers and the entire map. It runs offline.

1. Reset and leave host events off. Choose **Auto** and advance 100,000 beats. Check the compiler panel and expand **Last operation**.
2. Open **Check an exact clock**. Advance the probe by 1,048,576 clocks relative to the current state. Its two evaluations compare the complete machine states, elapsed time, wire counts and every public mask. Inspect individual station registers and RAM. The probe leaves the running network unchanged.
3. Change the dwell time or switch the route at West Fork. Check the newly inferred program on the next long jump. Try closing a station, then reopening it after a rewind.
4. Choose **Every station** under host events. A request can now end at the first visible departure. Multiple simultaneous signals cause one public return. The simulator continues from that boundary until it reaches the requested beat. The probe stops at the first return.
5. Compare **Dispatch**, **Projection** and **Auto** on identical starting states. The earlier and new apps exchange the same JSON snapshots. Browser storage availability depends on local settings.

## What the compiler discovered

Every default station has 92 bits of architectural state. The application supplies eight devices, ROM bytes, observation masks, initial states and wires. It provides no list of essential fields, beat duration, tile size, qualifying PC, known cycle length or expected result.

| Quantity | Discovered result on the default quiet layout |
| --- | --- |
| Shared interval | 27 clocks, including branch paths and a possible delivery inside the interval |
| PC update | Add 32 modulo 256 on each processor |
| Repeat key | RAM digits zero and one on each device, 64 bits total |
| Invariant fields | 512 bits, with specialization guards |
| Reconstructed fields | 96 bits, using the final interval |
| PC fields | 64 bits recovered using the stride |
| Independent groups | Two |

The 64-bit key is sufficient for repetition under the declared contract. The system still returns all 736 bits. It retains invariant inputs and program metadata. A default 100,000-beat advance covered 21,600,000 guest instructions, including 5,292 accounted for by generated expressions and 21,594,708 by exact repetition. There were 233,343 wire firings. These counts express simulated work. They measure neither physical CPU cycles nor processor frequency.

The [derivation](Proof.md) proves the reconstruction bound by eliminating fields whose future influence ends after a finite number of intervals. It covers simultaneous writes, multiple reports, public stops, instruction tails and shifted ROM addresses. A value that influences even an otherwise inert wire's count must remain available to the counting logic. The [compiler](web/projection.js) uses the same rules on unrelated networks.

## Does it transfer to new programs?

The compiler, C emitter, paired measurement driver, generator and primary protocols were frozen at c715b93 before two independent local draws. The distributions were known during development. Local Git records and hashes lack independent timestamp attestation.

The [blind campaign](lab/README.md) drew 76 networks containing 169 different ROM images. All 1,712 comparisons and 1,208 split-call checks matched their references. The cases included 200 distant answers through 281,474,976,710,656 clocks. Twenty history networks varied instruction tiles, register use, locations, links and the number of old values in memory. The compiler inferred four live bits per device, 16 or 32 shared clocks and the correct reconstruction depth from one through five in every one.

Six of the eight program families used generated instructions. In forced mode, 334 of 856 requests committed at least one generated interval. Short budgets, early public stops and proof refusals are included in the denominator. Irregular carry and unequal-duration paths used the earlier scheduler throughout. A projected interval requires a proof of synchronous return.

The [supplementary C check](lab/native.json) matched the independent reference across 504 queries on 44 networks, including 60 cases with counts exceeding 32 bits. The native adapter passed 7,936 railway boundaries and 1,280 deliberate guard refusals in release and sanitizer builds. The JavaScript and C code generators share their front end. Independent arithmetic and the Python scalar CPU provide separate checks of that shared logic.

### One experiment about observability

The [four-digit control](tests/history.js) increments the lowest digit and shifts its old values through three other RAM digits. All 65,536 initial vectors were tested three ways at large deadlines. Each final digit has an independent closed form based on its original position and the interval count.

With no observable transmission, a four-bit repeat key and three recovery steps suffice. Adding a count-only link that tests the oldest digit causes the current analysis to retain sixteen bits. Making the event public also produces a sixteen-bit key and a first-hit deadline. The checker compared all 196,608 results and cross-checked the arithmetic with dense execution on 256 inputs. This demonstrates sensitivity to the observation contract. A different method could count the initial transient separately and shrink the key further.

The first draft of this supplemental fixture encoded a zero-class opcode in the intended addition slot. The independent arithmetic rejected the resulting zero state immediately. The corrected fixture uses the register addition and retains a short lockstep check. The [lab record](lab/README.md) documents generator corrections and a flag mutation that motivated an extra control. All eleven final implementation mutations produced observable discrepancies.

## What it costs

The [portable comparison](bench/README.md) used a second seed to draw 64 configurations in the railway family. Each query covered 100,000 quiet beats. Each plan received six distinct starting queues with changed cooldowns. A fresh plan includes compilation on its first request. The table gives medians across the 64 per-layout medians. Warm cost is the mean of the following five calls in each trajectory.

| Method | Setup and first call | Warm per call | All six calls |
| --- | ---: | ---: | ---: |
| Previous Dispatch | 0.952 ms | 730.3 µs | 4.505 ms |
| Automatic projection | 2.603 ms | 55.4 µs | 3.024 ms |
| Hand-derived whole-layout repetition | 0.033 ms | 23.9 µs | 0.167 ms |
| Hand-derived component repetition | 0.048 ms | 22.1 µs | 0.173 ms |

The new automatic plan won 7 of 64 first calls, 64 of 64 warm comparisons and 46 of 64 six-call totals against Dispatch. The median of the **paired** ratios was 16.12 for warm execution and 1.42 for all six calls. Ratios are calculated per layout before aggregation. The hand-derived controls won all of the six-call comparisons against automatic projection.

![Cumulative ratio over six requests including construction](bench/prefix.svg)

This exploratory chart uses cumulative prefixes of the recorded trials. By the fourth call, projection had won 33 of 64 comparisons with prior Dispatch. The median ratio at that point was 1.008. The data give little reason to expect a universal four-call crossover.

At 10,000 beats, forced projection beat the automatic plan on 52 of 64 full six-query trajectories. The controller frequently delayed useful work. A six-use hint helped on 36 of 64. At the longer horizon, the automatic and forced methods covered identical work. The 64-call control and the separate fresh-process trials document how runtime variation and initial compilation can dominate these results. The study checked 35,880 timed answers, replayed 5,064 inputs and rejected 816 altered records. All raw measurements are preserved.

### Native deployment

On a separate default-topology C trial with sixteen starting states, the generated component variant averaged **1.219 microseconds per 100,000-beat query** in the median batch. Specialized repetition averaged 0.889 microseconds. Across ten measured rounds the generated component averages ranged from 1.000 to 6.010 microseconds. Including runtime setup, the component batch took 186.6 microseconds, the merged batch 68.7 and the specialized batch 14.3. The four-image demonstration build took a median 4.33 seconds to generate, compile and link. These are distinct charges.

The previous native scheduler encountered extensive speculation on this fixture. In a follow-up diagnostic it charged over 1.4 billion leaf clocks for 345.6 million useful device-clocks. The [native report](native/README.md) preserves that result, the window-size controls and all limitations. The hand-derived solver is the most informative comparator for the cost of executing the discovered recurrence.

All timing experiments ran on one shared host. Portable measurements use Node.js and exclude rendering. The C study uses a separate fixture and compiler. The application models architectural behavior and discrete communication. Analog device fidelity remains outside this experiment.

## Reproduce

From this directory use Linux, GNU Make, GCC 14 with sanitizer support, Python 3.12, Node.js 24 and Python Playwright with Chromium. Set HYPER_ID4_BROWSER for a separately installed Chromium executable. Use a valid logical processor number for new measurements.

| Command | Coverage |
| --- | --- |
| `make verify` | Frozen dependencies, earlier studies, standalone rebuild and recorded timing summaries |
| `make test` | Development controls, exhaustive history, application model, benchmark replay and native release |
| `make audit` | Blind draw, injected faults, native verification, address and undefined behavior sanitizers |
| `make browser` | Offline UI tests, exact probe, history and interoperation |
| `make replay` | All four groups |
| `make inspect CPU=3` | Recompute speculation and compare deterministic charges |
| `make race CPU=3` | New portable and native timings and deployment charges under the build directory |

No correctness check requires a timing win. Leak detection is disabled for the address sanitizer runs. Only Chromium was exercised for browser behavior. See [the protocol](Protocol.md), [freeze manifest](FROZEN.sha256) and [evidence manifest](EVIDENCE.sha256) for scope. The evidence manifest covers all tracked files in this study except itself.
