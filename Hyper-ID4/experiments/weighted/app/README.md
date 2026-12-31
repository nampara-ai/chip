# Clockwork

Open [Weighted.html](Weighted.html) in a current desktop or mobile browser. It embeds the same Dispatch, Projection, Weighted JavaScript files and both trained selectors the tests load. All requests stay on the device. Each experiment uses a single isolated Hyper-ID4 with no watches or wires.

![The clock inspector at a carry through two digits](Weighted.png)

## Try a boundary

The first display stops six instructions into a twelve-clock carry. RAM digit zero has changed. Register zero holds the next result. Select the amber store or press **+** to inspect its effect. Select the next bar to inspect a five-clock return. The bars show individual costs in guest clocks. The total below the plot sums the displayed window. The instruction strip shows up to sixteen instructions around the stop, with the next instruction in amber. Mnemonics and decimal operands follow the chip SDK. All addresses and stored values in the state panel use hexadecimal.

**Clock** requests an exact guest deadline. **Rounds completed** requests the cumulative cost of a specified number of full returns. Switching from clocks to rounds lands on the most recent completed boundary, subject to the displayed cap and cut handling below. The first positive return of the program counter to its starting residue modulo the ROM's shortest repeating tile ends a round. These examples have no PC observers. The full eight-bit PC remains part of the result.

The presets accept a hexadecimal initial value and decimal deadlines up to 2⁴⁸ clocks or 2⁴⁰ rounds. A separate 131,072-clock Weighted preflight checks correctness and folding before the first deadline above 1,048,576 clocks on each plan. The display excludes that separate preflight's work. Changing the initial value preserves the compiled plan. Repeated queries always start at the specified initial state.

Use the **code** button to inspect bytes, change the initial PC, RAM, registers and flags, or load a custom image. Hexadecimal bytes start at address zero. Short images use zero padding or a repeating tile whose size divides 256. The flags digit packs Z, C, N and V from low to high. RAM is listed from address 0 through F. Register digits run from R3 through R0. Custom images accept 65,536 clocks or 256 rounds so the independent interpreter can replay every instruction. A missing return after 256 instructions ends a round request at that cut. Clock queries continue to the deadline. Weighted hands the suffix to Dispatch, and the display shows that part of the instruction stream separately.

## Read the execution panel

**Weighted** requests the new engine. **Auto** uses the original forecast. **Auto 2** runs the separately trained decision tree from [challenger](../challenger/selector.js) and requests Weighted above its calibration limit. Switch between Auto and Auto 2 on the same deadline to compare their choices. Each strategy change starts a new plan with the same use hint. **Dispatch** and **Projection** select the respective earlier planners. The selected strategy reports the engine that ran. Projection can choose a Dispatch path. Round targets always use the Weighted engine. Auto 2 counts them toward plan use and displays the delegated engine’s single-call forecast. The planner detail view lets you set expected uses and start a fresh plan. Zero means unknown. It reports the model's total forecast over the remaining uses, incremental setup and savings relative to Dispatch, in host nanoseconds. A negative saving means the forecast favors Dispatch. The inner timing excludes top-level policy selection and initial plan construction. Each selector has its own setup model. Use the full benchmark harness for comparisons between selectors. Planner detail displays the active model and its calibration ceiling. Sustained break-even estimates the number of similar requests needed to cover setup when the chosen strategy has a lower recurring cost.

The latest engine call reports wall time from the browser clock in nanoseconds. Browser timer resolution can be coarse. The execution strip accounts for guest clocks spent in explicit stepping, compiled execution and folding. A warmed plan can fold a complete query using cached rules. The strip records the latest query. The app performs independent validation, chart construction and rendering outside the compiler.

## Independent reference

The processor sees the ROM image and machine state. The app alone knows preset identities. Loading unchanged bytes through the editor also runs them as an ordinary custom image. The trace, bar heights and round annotations come from [oracle.js](oracle.js). The state panel always displays the compiler's returned values. Every query checks elapsed clocks, all 92 architectural bits, empty observation channels and conservation of work. Weighted queries additionally check completed rounds, partial clocks and cut count. If rule saturation causes an early switch to Dispatch, the planner reports the completed Weighted prefix and counts the entire remaining suffix in partial clocks. The app verifies the handoff at a return boundary and uses the independent trace for the full round count above the chart.

For the three preset images the following derivations check large deadlines. Number rounds from zero. Write `x` for the starting word, `n` for completed rounds and

```text
P(d,u,n) = floor(((u mod d) + n) / d)
```

Each `P` counts crossings of multiples of `d` during `n` unit increments starting at `u`. Complementing the start within twelve bits converts decrements to increments for this count. Digit zero occupies the low nibble. All programs start with PC zero and R1 equal to one.

| Program | Parameter u | Clocks after n returns | PC modulo 256 |
|---|---|---|---|
| Carry | x | 5n + 4P(16,u,n) + 3P(256,u,n) | 16P(16,u,n) |
| Borrow | 4095 − x | 5n + 6P(16,u,n) + 3P(256,u,n) | 16P(256,u,n) |
| Gated update | x | 8n − 3P(16,u,n) | 8n |

In the carry image the common path loads, adds, stores, tests and jumps. A low wrap adds four clocks. A second wrap adds three. Both longer paths return through the next tile. In the borrow image a low borrow adds six clocks. A second borrow adds three. The middle path jumps back within the same tile. This is why the two PC formulas differ.

Carry and borrow leave the twelve-bit result `(x ± n) mod 4096` in the first three RAM digits. The final R0 value is the last updated digit. For a carry, the new low digit being zero indicates a middle update. A zero middle digit in that case indicates a high update. For a borrow the stopping value is fifteen.

Gated update increments RAM digit zero every round. It decrements the second digit whenever the new low digit is nonzero. A wrap avoids the second load, subtract and store, saving three clocks. The new second digit equals its starting value minus `n − P(16,x,n)` modulo sixteen. R0 holds the last written digit.

For a final increment, the carry and overflow flags signal result digits zero and eight respectively. For a final decrement, carry indicates a result other than fifteen and overflow indicates seven. Zero and negative follow the result directly. Zero rounds preserve the initial state.

Every full round costs at least five clocks. Binary search in the interval from zero through `floor(deadline / 5) + 1` therefore finds the unique greatest affordable round count. The formulas use exact integers within the JavaScript safe range at these limits. A direct interpreter executes the unfinished suffix, verifies the selected path length and independently replays the entire prefix through 1,048,576 clocks. Custom inputs always use scalar replay.

## Rebuild and test

Use the bundled Weighted.html to enable Auto 2. The build embeds the CommonJS selector and feature extractor inside local module wrappers and supplies their exact model inputs. The source index page skips that generated module.

Run from this directory with Python 3, Node.js and Python Playwright with Chromium. Set `HYPER_ID4_BROWSER` to a local Chromium executable to override Playwright's default browser.

```sh
make bundle
make check
```

`make verify` rebuilds the standalone page in the generated build directory and compares its bytes. `make test` runs the scalar, formula, deadline and corruption checks. It exercises all 256 opcodes over 256 register patterns, every starting word for the preset formulas, multiple complete wraps, custom ROMs, clock cuts and all policies at the maximum targets. Each architectural bit is flipped individually in a copy of a valid answer. Further mutations corrupt time, channels, RAM length and work counters. Each must fail verification.

`make browser` opens the bundled file with the network disabled, checks all 256 displayed instructions against the SDK disassembler, exercises the controls, monitors browser errors and network requests, checks the layout at seven widths and writes desktop and mobile captures under `../../../build/weighted/app/`. All checks use semantic assertions independent of host speed.
