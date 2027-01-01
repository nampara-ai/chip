# Strata control room

Start the [local application](../app/server.js) in the Strata directory after building the native modules. Use `node app/server.js` and open [the control room](http://127.0.0.1:8787/). Pass a port after the script name or use 0 to request a free port. All assets load locally. Stop the server with Ctrl+C.

The three tabs share one UI. Each has its own live state and branches. Choose a station to change a gate, insert work, select a phase or stop at the next watched event. **Play** makes repeated four-tick requests. **+1** takes one tick. Type a positive whole number in **Advance** or use the adjacent long-jump button. The browser sends long decimal strings intact. Node performs the clock arithmetic with BigInts.

## Inspect the last interval

* **Execution** shows the selected route. Native runs the event calendar. Recurrence uses the full dynamic state to look for a return. Hierarchy uses the compiled relations. Mosaic uses the frozen evaluator.
* **Ticks advanced** ends at the earliest matching watch or the requested deadline, including the last tick.
* **Calendar cuts** reports boundaries processed on the selected route. A batch can contain many simultaneous events. **Min. periodic ticks** on the hierarchy route displays the smallest complete-period coverage across its components. Each component can have a different transient and period.
* **Guest clocks** counts the ID4 instructions charged to sorter routines in this interval. Cell calls are also interval totals. **Total output pulses** in the cascade counts completed output pulses since reset. Its machines carry zero ID4 charges.
* **Check replay** uses the previous snapshot and the literal evaluator through the actual elapsed interval, with the original watch. It compares every final state field, the first mark and all tied lanes. The UI enables this bounded check after an interval of at most 4,096 ticks. A long search with an early hit qualifies. Selecting **Inspect complete state and program** reveals the state, mark, work fields and program declaration.

## Follow a pulse through four stages

1. Select **Cascade** and leave Totalizer selected. Click **Find next**. The first output occurs at tick 7,791,856. All commands delivered at that time are reflected in the state.
2. Click **Undo**, then **+10¹⁸**. At a quintillion ticks the Totalizer has emitted 128,339,275,655 pulses. The branch table shows this count, the number of armed stations and the oscillator pulse count.
3. Click **Fork**, **Start Armed**, then **Find next**. The next Totalizer pulse arrives four ticks later. Use **Check replay** for those four ticks. Select **Original** in the branch table to recover the unedited state.

The [cascade declaration](../app/scenarios.js) contains four two-digit machines. At reset the oscillator emits every seven ticks. Each group of 101 oscillator pulses starts the pickup's armed phase, with a two-tick delay. Each group of 103 pickup pulses starts Transfer, with a three-tick delay. Each group of 107 Transfer pulses starts Totalizer, with a four-tick delay. Every trigger also adds to its receiver's history digit. Local matrix updates continue during the quiet periods.

The unedited pulse schedule has a simple independent check. Suppose the k-th pulse of a source occurs at Pk + b for positive k. A receiver starts its armed phase on every d-th pulse. Since the armed delay a is shorter than Pd, each trigger completes before the next one, with no extra emissions during the ready phase. The receiver's k-th output occurs at Pdk + b + a. Starting with P = 7 and b = 0, three substitutions give

$$
t_k=7\cdot101\cdot103\cdot107\,k+9.
$$

The output count at T is the floor of max(0,T−9) divided by 7,791,847. This identity concerns reset operation without interventions. The test checks all three receiver counts and compares every state field across a split at 9,007,199,254,740,993 ticks.

## Factory and grid

These use the [original Mosaic scenarios](../../mosaic/app/scenarios.js). The [station guide](../../mosaic/sdk/Applications.md) gives the dispatch outage and demand shedding exercises. Factory and Grid permit up to one million ticks per advance and 4,096 per search. Cascade permits up to a quintillion per advance or search. Each branch retains at most 256 undo operations. Forks share the retained prefix. A session supports eight branches. Reloading starts a new workspace. The server retains the 16 most recently used sessions in memory and checks revisions before applying commands.

## Test

From Strata with the native modules available, run

```sh
node app/test.js
python3 -B app/smoke.py /path/to/chromium
```

The browser test requires Python Playwright. It exercises the timelines, gates, phase edits, replay, branch changes, undo, switching among all three scenarios, an exact integer above the safe range for JavaScript Number, and horizontal fit on 1,280 and 390 pixel viewports. The server tests include malformed requests, stale revisions, session limits, replay eligibility and long advances.
