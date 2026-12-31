# Dispatch with state projection

Open [Projection.html](Projection.html) in a modern browser. The file includes Cedar Basin, the original Dispatch compiler and the new projection compiler. It runs offline. The map, railway firmware, train rules, controls and saved timeline format come from [Dispatch](../../dispatch/README.md). This edition has a separate local save key. Export and load JSON snapshots to move a session between editions.

[![The projected repeat key and work counts for a 100,000-beat jump](Projection.png)](Projection.html)

## Try the compiler

Reset the network, leave host events off, select **Auto** and advance 100,000 beats. The default plan discovers the queue and cooldown digits at each station. The repeat key contains 64 bits across all eight processors. Its other fields include 512 fixed bits, 96 scratch bits and 64 program counter bits. The compiler discovers a 27-clock step, a 32-byte program counter stride at each station, and one step of history to recover the scratch values. The panel reads the actual compiler report on each operation. Different settings can change these findings.

Select **Dispatch** for the previous adaptive engine. Select **Projection** to request generated steps wherever the proof and resource limits permit them. **Auto** chooses when to invest in compilation. Switching policies pauses the simulation and prepares a fresh plan at the current beat. The railway state, recorded edits and future timeline survive the switch. Rewind and repeat a jump to compare runs.

Open **Last operation** to see the accounting. A single beat consumes 27 shared clocks and covers 216 guest instructions across eight stations. Explicit steps include replayed work. Compiled and folded steps count the guest instructions covered by generated updates and repeated intervals, respectively. The three counts sum to the guest total on a run without speculative overhead. Event probes count generated steps that returned to the earlier engine to pinpoint the first public stop. Build and reuse counts describe the last plan's lifetime. Private groups describe the current network. The projection group count and repeat key describe the last generated interval used during the operation. A zero group count there indicates that the operation committed no compiled steps. The badge shows the last request's strategy.

## Check an arbitrary deadline

Open **Check an exact clock**. Choose a deadline from zero through 1,048,576 clocks ahead. The probe uses two fresh plans from copies of the current states and assumes the current settings stay fixed. It checks elapsed time, each public mask, every wire count and every architectural field against Dispatch's forced lockstep execution. The plans share the device descriptors and the earlier engine supplies the fallback. The independent laboratory tests supply separate correctness evidence.

The check stops at the first visible signal or the deadline. Enter zero to inspect the current processor states. On the initial layout, set host events to **Every station** and check 20 clocks ahead. The first stop occurs on clock 19 with six simultaneous signals. Turning visibility off lets you inspect positions within the 27-clock beat. The default probe ends four clocks into a beat. Each row lists the PC, registers in order R3 to R0, the flags digit and all RAM digits in address order. The probe leaves the active timeline, telemetry and execution plan intact.

The probe runs synchronously, so a large deadline can occupy the browser while the comparison finishes. A browser that blocks generated JavaScript may limit acceleration. The clock counts describe the virtual machine.

## Rebuild and check

Run these commands in this directory with Python 3.12 and Node.js 24. Browser checks also require Python Playwright 1.45 or newer and Chromium. Use HYPER_ID4_BROWSER to select a local Chromium executable when necessary.

| Command | Action |
| --- | --- |
| `make bundle` | Rebuild the standalone file from the frozen Dispatch sources and the projection compiler |
| `make verify` | Rebuild under the product build directory and compare bytes |
| `make test` | Verify the bundle and exercise the embedded scripts in Node |
| `make browser` | Run both offline Chromium suites on the distributable |
| `make check` | Run the Node and browser trials |

The [Node driver](test.js) compares the bundled model with the previous release, the direct station recurrence and lockstep execution. It covers 252 edited intervals, 132 probes including all 27 possible stopping offsets after a long edited run, 18 seeks, 18 snapshot exchanges and a ten-million-beat timeline. Seven deliberate changes to outputs must each trigger the corresponding discrepancy. [Browser checks](browser.py) cover engine switching, the inferred repeat key, the off-beat probe, event ties, specific register and RAM results, and screen widths down to 360 pixels. [The original suite](../../dispatch/web/test_ui.py) also checks replay, snapshot corruption, movement, clock control, queue routing and paused animation. These tests make no assumptions about elapsed host time.
