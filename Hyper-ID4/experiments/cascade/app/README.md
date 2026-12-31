# Offline exact-state lab

Open [Cascade.html](Cascade.html) in a current desktop or mobile browser. All six original nonlinear program descriptors, the two earlier engines and the current compiler are embedded. The page makes no network requests.

1. Start with ROM 4. The initial target is 2^48 clocks. The processor completes 36,961,360,578,265 full returns and executes five more instructions.
2. Choose **Old limit** to reproduce the 16,777,216-return stop in the earlier Weighted study. The displayed charge should be 127,764,965 clocks.
3. Choose **2⁶⁴ rounds**. Compare RAM with the initial string. R0 and flags can retain the result of the final update. Expand the derivation panel for the initial transient and steady period.
4. Change an initial digit and evaluate again. Addresses in the input string increase from 0 through F. Every evaluation starts from the supplied state.
5. Select a first-store pause in the last stage. A public observation interrupts either query mode on that store, after simultaneous delivery. Remove the pause to request an uninterrupted horizon.

The sixteen rows display logical propagation order. Physical RAM addresses vary with the image. Each square denotes the continuation decision for one input from zero through F. An amber outline marks that digit's initial value. Choosing a row shows its first activation. The logarithmic bars show actual committed stores, including a store inside a partially executed round.

The [cross-check](reference.js) has the stage metadata supplied by the fixture generator. Cascade receives only the ROM, device and wire descriptors and state. The reference enumerates digit cycles, sums the trips at each event position, and inverts cost by ordinary binary search. It shares the earlier dense CPU for the scalar suffix. A disagreement in any state field, mask, clock or wire count hides the result. The page accepts up to 128 decimal digits. There is no UI input for arbitrary programs. The [SDK](../API.md) accepts ordinary program descriptors.

Use `make bundle` after changing the page source, `make test` for the deterministic bundle and arithmetic comparisons, and `make browser` for the offline Playwright test across seven viewport widths. The latter writes example captures below the product build directory. The HTML template references generated blocks and is intended for the builder.
