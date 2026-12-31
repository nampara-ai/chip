# Close the loop

Save [Feedback.html](Feedback.html) and open it in a browser. The file includes the actual compilers, one program generator and a separate arithmetic check. It needs no network access. The [SDK](../API.md) accepts arbitrary device images.

1. The default view stops on clock 94, the first store at stage sixteen. The feedback wire XORs the new digit six into stage one, which has just reached zero. The muted circuit counts the same wire event with a zero payload.
2. Step back one clock. All RAM digits agree. Step forward again. The first digit changes.
3. Choose **Next carry**. The inspector selects stage two. It has executed twice on the live machine and once on the muted one. Their clock totals differ because the target is now a round count.
4. Choose **One RAM period**. Both copies run for the live circuit's RAM period. The two steady periods differ. Change the step, stage count or starting last digit to recompile. Select any stage to see its physical address and store counts.
5. Choose a clock deadline or supply up to 128 decimal digits. Evaluation always starts from the selected initial state. The four and eight stage circuits preserve the other RAM digits. Only the active stages appear in the two strips.

The generator uses the ring structure from the [benchmark](../bench/Protocol.md). For an odd step k, multiply digit values by its inverse modulo sixteen to get unit increments. Each last-stage visit occurs after every earlier digit has wrapped to zero. The live wire advances the low digit by the new normalized top value. The muted payload advances it by zero. Each subsequent gap is 16^(width−1) less the corresponding advance. The sum of all live advances over a full set of top values is 120. The [cross-check](control.js) sums these corrections directly, counts stores by radix carries and runs the dense CPU over the previous full round and any partial round. The page suppresses the result on a discrepancy. The formula is specific to this demonstration and stays outside the compiler.

The [headless test](browser.py) covers seven viewport widths, parameter edits, adjacent clocks, periods, large budgets, invalid input and a deliberately damaged reference. The [arithmetic suite](verify.js) covers all 384 configurations, 16,896 answers, 8,448 scalar comparisons and 768 altered endpoint controls. The first carry time changes on 360 configurations. The remaining 24 send zero on their first pulse.

Run `node app/build.js app/Feedback.html` from the experiment directory to rebuild. Use `make viewer` for the numerical checks and `make browser` for offline browser tests.
