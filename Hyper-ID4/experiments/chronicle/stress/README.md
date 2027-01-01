# Supplemental long-orbit control

The timing ROMs from the original blind draw turned out to have short cycles. This is a follow-up challenge designed after that draw. The [Chronicle engine freeze](https://github.com/nampara-ai/chip/commit/ed5ff61b25bf95669c2884b516ffa8bac26e7e6b) stays fixed. Publish this protocol and the separate driver before drawing an independent seed. No development sample counts toward this control.

## Selection

Take a random permutation of the sixteen digit positions. Use one as a unit-step controller. On each return update all fifteen other digits using a circular sequence of in-place additions, nineteen randomly routed additions or subtractions, and one final conditional addition. Every operand pair in the randomized section has distinct source and destination. Entry is random. Initialize a unit payload. All arithmetic is modulo sixteen.

Generate at most 1,024 candidates in order. Accept the **first** with a proposed return period of $16\cdot8\cdot32767=4194176$ and duration strictly above a billion clocks. Screen with the frozen verified return evaluator. Require a return to the exact initial payload and controller at that count and a distinct state on division by each of 2, 7, 31 and 151. This choice deliberately favors a long recurrence. It makes no statement about prevalence. Screening uses no measured times. Include the attempt number and entire selected source. A failed screen or independent audit fails the challenge.

## Independent check

The scalar C oracle steps through every tick of the proposed period. At each visit to the entry PC it checks full state equality with the initial state. Other PCs cannot be full matches. It demands equality at the proposed period and rejects an earlier return. It saves the exact state at tick 1,000,000,000. If any two states strictly before period P repeated, determinism would permit deleting the intervening interval and returning to the initial state before P. The scan therefore certifies that every earlier state is distinct.

For the three original timing ROMs, frozen Dispatch dense independently records every full state up through first recurrence and verifies the billion-clock answers by reducing only the recurrent suffix. This separate audit does use period reduction. Neither of the timed C loop methods uses a full-state repetition search.

## Bench design

Pin one CPU. Report one scalar audit, the C setup, the JIT build, separate host preparation, and twelve runs of each of four C methods rotating order. All must equal the scalar result.

* Frozen native JIT uses `jit_compile_rom` with exact compilation disabled.
* Precompiled C executes the source arithmetic once per whole return and reconstructs the final partial return with ID4 steps.
* Specialized mathematical C measures one controller lap, builds its map on the unit vectors and powers that map per query. The controller starts at zero and returns to zero after sixteen updates. Every selected payload action is linear on the payload at fixed phase. Thus those vectors suffice. The program executes any shorter tail by the same C loop and scalar residue.
* Cached mathematical C precomputes the required power table once. Charge index construction separately. One stored matrix occupies 256 bytes. Compare the query phase with warm checked Chronicle. The C implementation exploits guaranteed properties of this exact source family and assumes their validity.

Also run one frozen automatic query, then twelve fresh verified plans and twelve fresh inferred plans, alternating which of the two runs first. Each plan serves one cold and one repeated query. Each query must reproduce the scalar state and report full guest accounting. Measure medians across all twelve trials, with a warm Node runtime after screening. Keep the screening, source lowering, combined laboratory GCC build and full scalar scan outside the plan and query measurements. The production solver never receives the expected period or answer. This is a selected, single-ROM stress case, separate from the original blind test.

## Replay

Run in the Chronicle directory after `make -C ../continuity native`. Check the frozen engines and manifests, validate the recorded score, and optionally rerun the expensive C experiment on a chosen CPU. An independent rerun should preserve the state, costs, attempt, period and work ledger. Timing varies.

```sh
make verify
sha256sum -c stress/FROZEN.sha256
node stress/long.js check
taskset -c 3 node stress/long.js "$(cat evidence/PERIOD_SEED)" > ../../build/chronicle/period-rerun.json
```
