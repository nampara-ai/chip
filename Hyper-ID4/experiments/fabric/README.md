# Hyper-ID4 processor fabric

[Open the offline timer](portable/Split.html) · [Run the C application](app/README.md) · [Proof](Proof.md) · [Native measurements](native/repeats/README.md) · [Interaction density](density/README.md) · [Protocol](Protocol.md)

This experiment extends the [processor hierarchy](../hierarchy/README.md) with state-bearing communication, adaptive register execution, a multi-stage interval timer and a measured sweep of host interactions. It preserves the v3.8 product, its SDK, and the earlier studies. The parent is [the published hierarchy tree](https://github.com/nampara-ai/chip/tree/466e01367705d41be12a212c1d4e6f57835bbd58).

## Try Split

Download [Split.html](portable/Split.html) and open the file in a browser with JavaScript enabled. Choose **Presets**, **Quick demo**, then **Start**. At two seconds the stage transition and periodic cue coincide. Edit names, durations, rounds and cue frequency while paused. You can seek, skip, save a schedule as CSV and replay it. The browser uses a monotonic clock for playback. Background throttling and sleep can delay alerts.

The [C version](app/README.md) runs two independent architectural states on the new processor fabric. The stage processor computes a successor and sends it to the cue processor. Its posted value selects the next duration. Both countdowns run guest instructions. The host defines the session, reloads timers at boundaries and handles the display. The [portable edition](portable/README.md) embeds exactly the same 256 ROM bytes and a JavaScript interpreter that steps the two processors in lockstep. Both editions generate a schedule whenever a valid configuration changes. Seeking consults that schedule. The application uses the event interface in a practical setting. It supplies no acceleration benchmark.

## Principal findings

**Observation frequency changes which execution strategy pays.** The [controlled density study](density/README.md) ran thirteen processors for 16,384 clocks with 18,895 state-bearing transfers on every trial. It varied the visibility of events to the host. The adaptive scheduler beat the specialized direct C control at zero, 12, 24 and 49 public events in both input orders. The direct control won at 98 and every denser setting tested. This brackets the change of winner for this fixture. These counts depend on the workload, window, event spacing and host.

![Host latency and folded work as event frequency varies](density/density.svg)

With 3,159 public events and the publisher listed last, input-order folding took 78.267 ms and replayed 18,948 times. Prioritizing a possible publisher reduced that to 4.151 ms and zero replays. The dedicated synchronous C control took 2.131 ms. The ordering rule came from this development fixture. A separate moving-publisher test changes the emitting device eight times and checks adaptation after every move. Its purpose is correctness.

**Shared mathematical summaries and native code serve different query lengths.** Five fresh processes checked 3,083,575 timed answers with identical work counters. Relative to the previous hierarchy AUTO, the general selector improved ten of sixteen charged fixed-program medians, with a 1.14 geometric mean speed ratio. Across individual runs that aggregate ranged from 0.988 to 1.189. The prebuilt register bundle improved all sixteen with a 6.15 geometric mean ratio against the same previous AUTO. Compared with direct calls into the generated code, its ratio was 0.99. Generating code and compiling the entire five-way harness took a median 10.21 seconds outside those intervals.

On two longer six-call workloads, the general selector's median totals were 45.8 and 109.4 ms. Direct native execution took 360.3 and 402.4 ms. Previous AUTO was faster than current general AUTO on both long medians. One general AUTO long sequence varied from 18.9 to 737.8 ms across processes. The [five-run analysis](native/repeats/README.md) preserves that spread alongside the [first-run data](native/README.md). The measurements are host latencies for exact event queries. They give no guest frequency or prediction of application performance on another system.

**Cross-component messages have an exact stopping rule.** A [three-processor experiment](Proof.md) combined state-dependent private updates with two simultaneous public writes into the same digit. The adaptive run reached the first alarm at clock 93,824,992,236,872. All three architectural states and the count of 187,649,984,473,746 routed messages matched a separate analytical calculation. The starting state is the loop header. The earlier reset-based alarm experiment included two initialization instructions. The [record](tests/first.json) distinguishes 144 native steps, 47 scalar steps, 93,824,992,236,825 certified clocks and 187,649,984,473,600 folded leaf clocks. Their sum equals three times the shared clock.

## Embedding the runtime

Compile [fabric.c](fabric.c), [native/engine.c](native/engine.c) and [../hierarchy/runtime.c](../hierarchy/runtime.c) with the client. See [the application](app/split.c) for a complete example. The code uses C17 with GCC. The optional [code generator](native/emit.py) accepts actual ROM bytes and an observation. The predecoded register engine handles arbitrary entries and programs. [Engine details](native/README.md) describe the cold probe, promotion budget, generated-code guards, fallback and accounting.

Use [engine.h](engine.h) to construct a scalar, native, forced exact or adaptive engine. A device in [fabric.h](fabric.h) borrows its engine and an array of up to 64 watches. Each watch compares selected bits of the fetched opcode and post-instruction state. The device's publication mask identifies which hit bits the host sees. A wire names a source device, trigger mask, source field and nibble index, signed scale and bias, target device, target RAM digit and write mode. A source can send a RAM digit, a register, the flags at index zero or either nibble of its PC. The result is the low four bits of scale times the selected value plus bias. A scale of zero sends a constant. Hits are evaluated before any routing. Each wire fires once if any trigger bit matches.

At a digit with multiple simultaneous writers, the last active SET in declaration order supplies the initial value. In the absence of a SET the post-instruction digit supplies it. Next apply all XOR payloads, then all ADD payloads modulo sixteen. All reads use the original snapshot. This ordering prevents a receiver's own outgoing payload from changing when another processor writes to it on the same clock.

Create a fabric with `fabric_new`. It copies descriptors and links and retains scratch arrays. Keep borrowed engines and watches alive, hold watches immutable, and serialize access. Engines can be shared among devices. Each port holds one full 92-bit state in original device order. Supply the port count, a shared deadline and a positive speculation window to `fabric_run`. A successful return reports the first public clock or the deadline, all published masks and the post-delivery states. A zero deadline clears masks and advances nothing. Host edits can be made between calls. Bound deadlines at any known external input. Structural errors or allocation failure return null or false. A failed run leaves the caller's ports and receipt untouched. Release the fabric before its engines.

| Strategy | Policy |
|---|---|
| FABRIC_SYNC | One shared clock per window, with ordinary engine calls |
| FABRIC_FLAT | One component with whole-state recurrence search |
| FABRIC_GROUP | Components discovered through private-capable links, ordinary local execution |
| FABRIC_FOLD | Independent local recurrence search within each window |
| FABRIC_ADAPT | Local recurrence and priority for a possible publisher, then the most recent reporting component |

The specialized direct timing control is separate from FABRIC_SYNC. All modes run sequentially on the host. Cross-component effects require public hits. The last clock of each component's speculative advance stays open until all components agree on the time. A later sibling can force replay to an earlier clock. The [proof and example](Proof.md) explain why this preserves conflicts, ties and every hidden effect. A receipt counts attempts in native, scalar and certified work, and retained intervals in folded work. Saturation sets a flag. An engine's cumulative work counters use unsigned modular arithmetic.

## Evidence and replay

The local compiler freeze was 58bb12d8ac20119981dcad6241d99da9cad3791e. The [compiler manifest](FROZEN.sha256) binds the tested implementations, primary drivers and prior manifests. The [seed](SEED) was drawn afterward. The [evidence manifest](EVIDENCE.sha256) covers the study directory except itself. This records local chronology without an external timestamp. The development fixtures, random draws, secondary timing runs and application tests have separate roles.

The [fresh draw](tests/draw.py) checked 960 episodes across 96 networks and five schedulers. All 4,800 results matched the Python reference, including 128 tied episodes and 284 quiet episodes with transfers. The draw included 3,208 digit updates combining all three write modes and 3,948 with competing SETs. The [boundary suite](tests/boundary.c) includes 20,480 conflict checks and 257 repeated-state cases through the unsigned maximum. The [engine suite](native/test_engine.c) checked 1,060,867 comparisons including all opcode and flag combinations and 128 fresh random images. The density oracle matched 6,310 boundary vectors. Additional corruptions are listed in each study.

From this directory on Linux use GCC, GNU Make, Python 3.12, Node.js, coreutils and binutils. Browser checks use Python Playwright and Chromium. Set `HYPER_ID4_BROWSER` when the Chromium executable is outside Playwright's default location.

```sh
make verify
make check
make replay
make race CPU=3
make -C app run
```

Verification reads the archived ledgers and checks the manifests. Check builds fresh release and sanitizer executables, compares deterministic evidence and checks both timer implementations. Replay also exercises both browser user interfaces. Address and undefined behavior sanitizers cover the C controls and application with leak detection disabled. The Python shared-library campaign uses release and undefined behavior checks. The optional race target uses an available logical CPU and writes new samples under the product build directory. No performance threshold controls correctness. The original runs used CPU three of an AMD EPYC 9V74 and GCC 14.2.

The next performance question is whether recent observed event spacing and measured replay work can predict when to switch a group to a dense synchronous implementation. It calls for independently generated topologies, several competing publishers and a workload that changes density mid-run.
