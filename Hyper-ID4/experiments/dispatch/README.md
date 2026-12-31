# Dispatch | Cedar Basin

[Offline simulator](Dispatch.html) · [Model and proof](Proof.md) · [Portable compiler API](Portable.md) · [Native compiler API and measurements](native/README.md) · [Independent draw](lab/README.md) · [Research protocol](Protocol.md)

Eight Hyper-ID4 processors run eight freight stations. Every train moves through the network by a write from one processor to another. The host can change schedules, redirect traffic, inspect a queue, request departure notifications and rewind. Each station executes a real 256-byte guest ROM. The app contains the JavaScript compiler, ROM and model in one file. The [C17 compiler](native/dispatch.h) runs the same machine image in a separate verification build.

[![Six departures during the first beat with both junctions crossed](Cedar-Basin.png)](Dispatch.html)

## Try a controlled experiment

Download [Dispatch.html](Dispatch.html) and open it in a current browser with JavaScript enabled. It runs offline. Start from a reset if a previous session is visible.

1. Press **Step** once. Six trains depart. The map shows the committed queues. The moving cars illustrate those transfers. Select a station to change its dwell interval or hold its departures. The maximum fleet is fifteen.
2. Reset. At West Fork choose East Quay. At East Fork choose Stone Mill. Select Harbor and **Hold departures**. Advance 100 beats. All eight trains should gather at Harbor. Reopen Harbor and step once. One train reaches Hillcrest.
3. Reset. Leave **Host events** off and advance 100,000 beats. Expand **Last operation**. The default layout transfers 233,343 trains across the eight queues, including repeated trips by the same cars. The controller executes 12,096 processor steps and accounts for the remaining 21,587,904 by exact repetition.
4. Reset. Select **Every station** and repeat the jump. The same queues and transfer totals now require individual public stops. Compare the signals and stops. Several stations can fire on the same clock. The UI consumes those notifications synchronously during a jump.
5. Scrub back to an earlier beat and step forward to reproduce the original actions. Changing the past creates a new continuation after confirmation. Export a JSON snapshot first to keep both. The event setting is itself a recorded change. Seeking reconstructs the target without reissuing passive notifications.

A beat takes 27 clocks on each of eight CPUs in parallel. Host events are returns to the host simulation function. The display refreshes on user actions or animation frames. The browser can pause on a large synchronous jump. Automatic local save depends on browser storage availability. Export provides a portable copy. Each history holds up to 10 million beats and 4,096 changes. The moving cars, track geometry and camera belong to the display. The discrete model covers station queues and transfer timing.

## What the compiler learns

The compiler receives the firmware, observation masks and wiring. It checks the instruction sites where signals could arise. It removes impossible triggers, joins devices that could influence each other before the next public stop, and prepares two execution paths. Dense execution advances the processors together. Sparse execution can explore groups separately, replay an overshoot and account for complete repeated intervals. Both stop at the first observable clock, returning all simultaneous signals and all committed writes.

The portable selector measures recent wall time per committed clock and predicts the next public gap. The native selector prices actual work counters. Both can start with a short direct probe and continue through a quiet interval in sparse mode. Changing the wiring or publication mask recompiles the plan. Updating a queue or dwell changes the processor state. Neither compiler contains station names, a railway instruction address, a special period or a workload answer.

This study extends the [fabric](../fabric/README.md). The [parent published on GitHub](https://github.com/nampara-ai/chip/tree/5535dbbd2b942a7dd95d179bfbb2a6343b1295eb) and local parent 9e8afa4 share Git tree c0472f36b78a8d80e43c5d19119a5b502d265369. The v3.8 SDK and earlier experiments are preserved.

## Results

**The visibility of intermediate events controls the value of repetition.** With reporting off, the default stations spend most of a long run in short, independent cycles. With a notification on every departure the application returns to the host almost every beat. The fastest application-specific method in our supplementary experiment uses a much smaller state description than the processor compiler. The evidence supports automatic discovery of useful independence and exact repeats for supplied machine networks. It leaves a substantial performance gap to a specialized solver given the right state variables.

### Native execution on changing traffic

A single C plan handled sixteen processors and seven phases of changing publication frequency on one continuous trajectory. The compiler removed sixteen impossible wires and recovered eight independent pairs from one apparent component. The automatic plan switched five times over 28,672 shared clocks, using 16,990 dense clocks and 11,682 sparse clocks. Forced sparse execution needed 1,799 replays. Automatic execution needed zero.

Seven complete warm trials gave median wall times of **2.095 ms automatic**, 3.338 ms forced dense and 9.204 ms forced sparse, including plan construction. Automatic won six of seven against dense and seven of seven against sparse. The automatic range was 1.93 to 5.49 ms. This designed fixture favors local repetition. All three policies paid for the same constructor. The [full report](native/README.md) separates setup, CPU time, wall time, phase results and assumptions. This is a different workload from the railway.

### Portable railway including setup

The [driver](tests/race.js) uses fresh instances on Node.js 24.24.0 on a shared AMD EPYC 9V74 host, Linux x64, pinned to logical CPU 3. It times setup plus advance with a monotonic clock. The direct comparator updates all eight queues once per beat and produces the final register, flag and PC values. It counts the visible departures and simultaneous stops within that recurrence. The virtual machine returns the actual intermediate states at each public boundary. All measurements exclude drawing and validation. The comparison describes end-to-end model costs for different interfaces.

Each cell is the median of five warm total wall times in milliseconds following one warmup. The [144 raw samples](tests/times.json) and [recomputed summary](tests/medians.json) preserve setup and execution separately. The total median comes from the sum in each trial. Summing separate medians can give a different number.

| Beats | Host events | Stops | Direct beats | Automatic | Dense | Sparse |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | Off | 0 | 0.019 | 0.215 | 0.206 | 0.224 |
| 100 | Off | 0 | 0.024 | 0.448 | 0.546 | 0.445 |
| 10,000 | Off | 0 | 1.040 | 0.429 | 44.061 | 0.548 |
| 100,000 | Off | 0 | 12.539 | 0.490 | 432.511 | 0.446 |
| 10,000 | Junctions | 5,005 | 1.152 | 54.214 | 56.910 | 93.555 |
| 10,000 | Every station | 9,995 | 1.160 | 55.039 | 57.397 | 280.633 |

For 100,000 quiet beats the ratio of direct to automatic medians was 25.57. Automatic times ranged from 0.364 to 8.133 ms. The direct range was 10.521 to 30.793 ms. At 10,000 beats with every station visible, automatic execution took 47.44 times the direct median and handled 23,343 public signals. All three virtual modes executed at least 2,160,000 instructions. The close differences between automatic and dense on frequent notifications are within the observed variation. The timings measure wall time for exact state queries. They supply no processor frequency or frame-rate claim.

### Giving the direct model repeat detection

After inspecting the primary result, we froze [a second comparison](tests/Controls.md) and [its driver](tests/controls.js) at 9d55353, then drew [64 layouts](tests/SEED). These runs use prepared inputs, charge fresh virtual plan construction and omit the browser history layer. They include the default as a separate control. Do not pool times across the two experiments. Each method computed all eight architectural states and every sent total through 100,000 quiet beats.

| Method | Default median in ms | Median of 64 layout medians in ms | Range of layout medians in ms | Layouts faster than automatic |
| --- | ---: | ---: | ---: | ---: |
| Direct beats | 12.5344 | 11.5550 | 9.9191 to 14.0618 | 0 |
| Whole railway repeat | 0.0181 | 0.0222 | 0.0109 to 0.1368 | 64 |
| Independent station groups with repeats | 0.0363 | 0.0425 | 0.0227 to 0.2296 | 64 |
| Automatic virtual processors | 0.9984 | 0.8745 | 0.2905 to 5.2841 | Reference |

The median paired ratio of direct beat time to automatic time was 12.30. Whole-railway folding took 2.97 percent of automatic time by median paired ratio. It can compare queues and cooldowns once per beat, infer the PC from time and regenerate scratch registers on the last beat. The general compiler compares full architectural state at instruction boundaries. On the default layout the whole-layout control evaluated 416 station-beats. The component version evaluated 196 station-beats and still took longer. Partitioning itself has a cost. The [raw 1,560 observations](tests/controls.json) record executed station-beats for the direct methods and instruction steps for the processor. The [summary](tests/summary.json) uses the 64 fresh layouts for all paired ratios. This small deterministic simulation leaves wider domains open.

## Verification record

The portable freeze at 185f6aa and native freeze at b960619 preceded their respective new draws. All freezes and seeds are local records. The distributions were known to the implementers. The rail application and phase fixture are development examples. The [protocol](Protocol.md) identifies the separate studies.

* The [portable draw](lab/README.md) passed 3,636 comparisons including simultaneous masks, conflicting assignments, changing publishers and arithmetic cases through two to the forty-eighth clocks. The Python model evaluated 674,501 individual steps. The separate opcode audit compared 1,048,576 inputs. Operand aliases can produce duplicate states.
* The [native tests](native/checks.txt) passed 4,194,304 observation probes and 4,608 comparisons on 128 generated networks. Release and address plus undefined behavior sanitizer records agreed. The C scheduler control shares the scalar ISA with the compiler. Python provides a separate ISA implementation for the portable tests.
* The [direct station recurrence](tests/yard.js) provides exact state, counts and event times independently of either compiler. The [cross-engine fixture](tests/rail.c) covered 104 successive configurations, 1,735 boundaries including 794 simultaneous public returns, and 238,479 transfers per policy. Each implementation compared 41,640 full device states across automatic, dense and sparse modes. The fixture covers 2,879,577 shared clocks per mode.
* The [timeline record](tests/yard.json) includes 36 sessions, 1,152 attempted edits, 360 seeks, 72 imports, 144 rejected damaged saves and a ten-million-beat replay with 23,333,343 transfers. The [browser tests](web/test_ui.py) exercise the source and standalone app in offline Chromium, including pointer and keyboard input, export and import, rerouting, history forks, controlled animation time and mobile widths down to 360 pixels. Other browser engines remain untested.
* The portable checker rejected 1,920 damaged answers. A supplemental [mutation driver](tests/mutate.py) changes ten pieces of compiler logic in temporary copies. Each produced an actual wrong answer on a test set the original passed. The [first discrepancies](tests/mutations.txt) cover carry, wrap, high watch bits, internal delivery, priority, bias, counts, stop time, repeated route counts and replay rollback. Native tests detected four implementation mutations. Timing checkers rejected 2,232 portable and 20 native field changes. These checks establish consistency with the recorded witnesses and accounting rules. They cannot independently certify the host clock or detect every fabricated timing.

## Reproduce

Use Linux, GNU Make, GCC with address and undefined behavior sanitizer support, Python 3.12 and Node.js 24. Run the following from this directory. The browser target also needs Python Playwright 1.45 or later with Chromium. Set HYPER_ID4_BROWSER to an existing Chromium executable if needed. The native audits disable leak detection. Timing variation never determines a test outcome.

| Command | Purpose |
| --- | --- |
| `make verify` | Frozen inputs, parent manifests, rebuilt bundle, recorded timing ledgers and regenerated supplemental witnesses |
| `make test` | Seeded draws, independent ISA comparison, source mutations, timeline and release cross-checks |
| `make audit` | Instrumented C tests and railway fixture |
| `make browser` | Offline Chromium checks on both application forms |
| `make replay` | All four targets above |
| `make race CPU=3` | Fresh pinned trials, including direct repeat controls, under the product build directory |
| `make bundle` | Regenerate the distributable HTML from the web sources |

Change CPU to an allowed logical processor for a fresh benchmark on a different machine. The [evidence manifest](EVIDENCE.sha256) covers this directory except the manifest itself. Prior products and their archive checks remain unchanged.
