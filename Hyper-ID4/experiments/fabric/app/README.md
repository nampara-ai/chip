# Split

Split is a local interval timer for practice, work blocks and breaks. The C build constructs a session from the first public events of two communicating Hyper-ID4 processors. The browser plays that schedule, gives live visual or optional audible cues and exports it as CSV.

## Run

On Linux with GNU Make, GCC and Python 3.12, run these commands from the Hyper-ID4 directory.

```sh
cd experiments/fabric/app
make run
```

Open [Split](http://127.0.0.1:8077/) on the same machine. Use `make run PORT=8088` to pick a different port. Stop the server with Control C.

Choose **Presets**, then **Quick demo**. Press **Start**. At two seconds the first stage and periodic cue coincide. The screen moves to Go and briefly shows Stage + cue. Press Pause, scrub the timeline, resume, or use Next stage. Reset returns to the start. A completed session can be restarted. Sound starts off. Enabling it plays a short test tone. A simultaneous stage change and cue produce one stage tone.

Edit the session while stopped or paused. Enter durations as minutes and two digits of seconds. Each stage can run from one second to 1,092 minutes and 15 seconds. Use up to twelve stages, one to 99 rounds and at most 24 hours total. A positive cue interval counts continuously across stage changes. Zero turns periodic cues off. A valid edit generates a new schedule from the start. The last valid configuration stays in browser storage when available. Reloading starts it at zero. Stage names stay in the browser. The server receives numeric settings only.

**Export CSV** saves the full planned schedule including future events. It records guest clock, elapsed seconds, round, stage, stage-completion bit, cue bit and stage name. Stage and round numbering in CSV begin at one. The table in the browser shows a moving window of up to forty events. The file describes the schedule and cannot attest to the wall time of a real session or the delivery of a sound.

## How the processors run the schedule

[split.c](split.c) builds a single 256-byte ROM. Two guest states use it independently. The stage processor counts down the current interval. The cue processor counts down a separate recurring duration and receives the next stage number. With cues off its public watch is disabled and its mailbox stays active. [The fabric](../fabric.h) publishes a watch for the store to RAM digit three that leaves the low sixteen bits of RAM at zero. It checks the executed opcode and all four digits. This avoids false positives during a partial borrow.

One simulated second consumes exactly 24 guest clocks. Each 32-byte instruction block has balanced paths. The ROM contains eight copies. The program counter wraps naturally at byte 256. Neither hardware speed nor the real browser refresh rate sets this conversion.

For a session with $n$ stages define $b=16-n$ and let $j$ be the current zero-based stage. The host initializes register one to one, register two to zero, register three to $b$, and digit six to $b+j$. The stage processor loads digit six and adds one. A carry means the sum wrapped to zero. That path retains zero. The other path subtracts $b$, leaving $j+1$. Both branches store the result in digit four after exactly six instructions. The result is $(j+1)\bmod n$.

Three instructions decrement the low digit. Each of the three higher digits costs five instructions. Loading a digit preserves carry. The subtraction flag indicates whether the previous digit avoided a borrow. If so, the next digit subtracts zero. Otherwise it subtracts one. This propagates the borrow through the four nibbles in $6+3+3\times5=24$ clocks. A positive initial countdown $d$ therefore first reaches the watched zero at clock $24d$.

A stage watch triggers a data-bearing SET wire. It copies digit four from the stage processor's immediate post-instruction state into digit four on the cue processor. The controller reads the posted number at the shared event boundary before the next guest instruction. It checks that number against the configured stage order and uses it to select the next duration. A posted zero advances the round or finishes the session. The host owns the duration list, round count, reloads and user interface. An independent cue event reloads the periodic duration. Ties commit both actions together. A positive speculative window no larger than the configured cue interval bounds replay when frequent cues interrupt a long stage.

## Playback and scope

[The server](server.py) runs the guest computation once for each configuration. The browser uses a monotonic clock and a binary search of the event times for playback. Moving the slider performs a lookup in this computed schedule. The interval timer uses the adaptive engine and can run entirely on its native path. Playback seeks and instant transitions give no measurement of native throughput or symbolic acceleration.

Keep the tab open and the device awake for live cues. Browsers can throttle background tabs, delay audio or suspend the clock. The UI catches up on wake and signals the latest crossed event once. A manual seek updates the view silently. The precise result is the guest schedule. Audible cues depend on the host.

## Verification

From this directory run `make test` and `make audit`. The second build enables address and undefined behavior sanitizers with leak detection disabled. [The test](test_split.py) feeds the actual `--rom` bytes to the [independent instruction interpreter](../../../reference/ID4-3G/verify/id4.py). It covers every 16-bit countdown word, every permitted stage successor and all eight placements of the repeated block. It checks the update after exactly 24 clocks, the store location, preserved state and rollover. The configured sample contains 65,614 frame tests. It varies the countdown and stage together, with separate coverage of all 78 stage transitions.

A separate arithmetic reference merges the cumulative stage durations and integer multiples of the cue interval. It compares complete guest event rows, stage IDs, ties, route totals and work bounds. The 144 sessions include a full 24-hour day with one cue per second, boundary cases for each borrow depth, the maximum stage length, and 96 seeded random plans. The two builds agreed on all 92,646 event rows including 56 simultaneous stage and cue events. Eight malformed plan controls were rejected.

Run `make browser` with Python Playwright and a local Chromium installation. Set the environment variable `HYPER_ID4_BROWSER` to a compatible executable if Playwright's default is unavailable. The [browser check](browser_test.py) starts an ephemeral loopback server and an isolated browser context. It controls the playback clock and checks a simultaneous event, pause and resume, seeking, the final deadline, download contents, editing, persistence and overflow at four viewport widths.
