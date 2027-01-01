# Foundry factory workbench

The workbench runs an interactive three-feed parcel sorter. At any factory tick you can change a gate, fork the timeline, replay the latest interval in three ways and inspect the generated ID4 instructions from a real call.

## Run offline

From the Foundry directory, run

```sh
node app/bundle.js /tmp/Foundry.html
```

Open the resulting HTML in a modern browser with JavaScript, BigInt and structured cloning. You can also open `app/index.html` directly within the checkout. The bundle embeds the scripts, styles and vector drawing. The session lives in browser memory. Reloading clears it.

The browser uses Foundry’s factory compiler, Continuity’s scalar ID4 interpreter, Chronicle’s history and tick simulation, and the original Chronicle sorter drawing and base styles. The browser paths run in JavaScript. The native module has its own tests and measurements.

## Follow a parcel

1. The initial screen shows tick 2,800. Solid boxes represent waiting parcels. Faded boxes indicate drive phase. A light shows whether each gate can admit a parcel. The packer scans from the lane shown below the conveyor.
2. Keep **Buffer fills** selected and press **Find next**. Feed A fills at tick 3,719. Open **Inspect ROM** and press **End**. The captured edge detector produces `rise = 1` because the buffer became full on that tick.
3. Close the inspector, step back one tick and press **Fork here**. Hold Feed A. Jump **+1 h**. Both timelines now show results for tick 363,718.

| Timeline | Shipped | Buffered | Rejected |
| --- | ---: | ---: | ---: |
| Original | 4,040 | 12 | 796 |
| Feed A held at tick 3,718 | 2,848 | 0 | 0 |

Holding the feed prevents future arrivals. The original admits enough extra parcels to ship 1,192 additional units during the hour. Interpret the rejection count together with the shipment count.

The packer tries service before arrivals at each tick. A gate edit takes effect after all actions at the displayed tick. Multiple edits at that time retain insertion order. The clock uses 100 factory ticks per simulated second. Packer use divides shipments by enabled service opportunities and truncates to one decimal place. The four signal bits follow raw drive pulses even while a gate is held.

**Find next** searches the next simulated day, respecting future edits on the selected timeline. A fill requires a transition from below capacity to full. A full buffer that ships one parcel and immediately refills on the same tick ends where it started. The search leaves the clock unchanged when it finds no matching event.

Editing a past tick automatically creates a new fork. **Fork here** inherits every edit through the current tick. A history entry returns to the state after all same-tick edits. The comparison table evaluates all branches at the displayed time. The slider uses up to 10,000 positions. **Exact tick** accepts up to 120 decimal digits. The time and aggregate counters use BigInt. Playback pauses when the page becomes hidden.

## Two clocks and three execution paths

One factory tick can contain zero, one or several ID4 calls. Each call consumes a path-dependent number of guest instructions. The host selects due events, orders lane scans, unpacks queue digits, adds totals and applies edits. Generated routines compute occupancy and fullness, dispatch choices, admission, queue arithmetic, full-buffer edges and telemetry. A routine starts at PC zero with its input digits in RAM and fresh scratch state. Its terminal self-jump serves as a return address. Costs count instructions through arrival at that address.

| Replay path | Evaluated work | Browser counter |
| --- | --- | --- |
| Host simulation | Chronicle’s scalar factory rules on every tick | Factory ticks stepped |
| Direct ID4 | Host event scheduler with each generated routine interpreted by Continuity | ID4 instructions executed |
| Analytical | The scheduler with checked tables, lane caching and reuse of repeating cell states | ROM table lookups issued |

A lookup represents one materialized call. A lane cache hit reuses an entire sequence of operations for a lane. Recurrence reuse covers all logical calls across the repeated span. The detail line reports the logical calls and their ID4 clocks, including repetitions. The number of repeated factory ticks measures the interval covered by recurrences. These counts exclude compilation and browser rendering. A performance comparison needs separate measurements of elapsed host time.

To see the distinction, choose **Original**, enter tick 50,000, choose **Last 50,000 ticks** and press **Check replay**. The tick simulation steps 50,000 times. Direct execution runs 166,961 ID4 instructions in 8,435 calls. The analytical path issues 1,201 lookups. Its 266 lane cache hits account for 850 further calls. Recurrence reuse covers the remaining 6,384 calls over 37,800 factory ticks. Both ROM paths account for the same 166,961 logical ID4 clocks.

The receipt under the slider describes the latest forward query. Restoring a historical position reports that action separately. Moving, editing, switching branches or changing the replay window clears the previous comparison.

## What a successful replay establishes

For displayed tick T and selected window W, the start is the larger of zero and T minus W. All three paths receive separate copies of the same historical state at that tick, including edits already applied there. Every later edit through T divides the replay into intervals. Each path advances to the edit time before applying the edit. The checker compares every state field before and after each edit, at T and against the displayed result. This includes the exact tick, per-lane depths, gate states, shipments, rejections, cursor, packer state, idle count and signal.

For each nonempty interval the checker also compares both ROM paths’ logical calls and clocks, checks the direct instruction count and host tick count, and checks accounting bounds. The sum of lookups and lane-cached calls equals the logical call count when the recurrence span is zero. A positive span leaves a positive residual call count. The direct path must perform zero lookups, reuse zero lane operations and repeat zero ticks.

A match covers the compared boundaries in the selected window, at most 50,000 ticks. A trillion-tick jump followed by a short replay leaves the earlier prefix outside that comparison. All paths share the checkpoint, configuration and gate-edit function. The two ROM paths also share a scheduler. A bug common to those components can escape the comparison. Counts of internal work receive consistency checks. The browser comparison alone supplies neither a proof of every intermediate state nor an independent timing measurement.

## Inspect a call

**Inspect ROM** pauses playback and runs the selected replay when a current result is needed. The first selection shows the most recent routine from direct replay, its input digits, feed and factory tick. At tick zero or after an interval with no calls, the selector offers routine examples. **Try different inputs** starts a separate trace using the selected digits. Selecting the recorded call again restores the captured inputs. Experiments in the inspector leave every timeline unchanged.

The inspector exposes the 8-bit PC, four 4-bit registers, four flags and all sixteen RAM nibbles. Amber identifies values that changed since the preceding instruction. The ROM listing highlights the current PC, including the terminal address on completion. Assembly operands use decimal. Addresses, bytes and machine values use hexadecimal. Input digits begin at RAM address zero and output digits begin at eight. Output slots show provisional values until the routine finishes.

The equation above the listing comes from the compiler’s ordered assignments. Each assignment ends with one store in this lowering. The inspector groups bytes through that store and checks that the store count matches the number of equations. The instruction slider indexes a recorded scalar trace from entry through return, so clock zero shows the input state. The displayed minimum and maximum costs cover the complete legal input domain of the selected routine.

## Check the workbench

From the Foundry directory, run

```sh
node app/check.js
node app/bundle.js /tmp/Foundry.html
python3 app/smoke.py /tmp/Foundry.html
```

The Python script uses Playwright with Chromium. An optional second argument selects a browser executable. It exercises desktop and phone layouts, active call capture, a deliberate borrow, every routine’s disassembly against the Python SDK, replay, event search through recorded edits, branching, playback and exact times above the safe integer range.

The Node suite checks four successful replays including same-tick edits, a fork, an exact suffix boundary and a clock above ten to the fortieth power. It injects 71 changes in state, edit application and accounting and tries five invalid replay windows. Each injection must trigger rejection. The tests use deterministic state and count checks.
