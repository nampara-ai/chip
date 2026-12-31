# One bit, two futures

Open [Quotient.html](Quotient.html) locally in a recent browser. The single file contains both engines, controls and all 24 programs from the [large handoff study](../stress/README.md). It needs no network or server.

1. Keep Payload 0 and Live bit. Select Before write and inspect stage four. The two starting states differ in one bit. At write, the terminal stage leaves the first digit at zero or eight.
2. Select Two rounds. The second round consumes six clocks in A and 106 in B. Compare elapsed clocks at equal completed work.
3. Select Overwritten bit. Step between Before write and At write to see a competing SET erase the contribution. Both runs still count the earlier firing.
4. Enter a clock or return count, including a very large decimal integer. Select a RAM digit to trace it and use the single-step buttons to inspect a boundary. The action labels always concern the first terminal visit.

The [control](control.js) enumerates complete states at return boundaries with the scalar engine. It extends the repeated segment with exact integer arithmetic and single-steps the suffix. These programs have deliberately short orbits. Both controls share the digital specification and use the same board data. A discrepancy hides the result. The [independent Python study](../stress/scalar.py) supplies a separate check outside the browser.

From the experiment directory, `make viewer` rebuilds the bundle, compares its bytes and runs 1,728 comparisons and 96 damaged-result checks. `make browser` uses Python Playwright with Chromium offline, tests seven widths and forces an error in the scalar transfer counts. Set HYPER_ID4_BROWSER to a compatible browser executable if needed.
