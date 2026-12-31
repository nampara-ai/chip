# Held-out results and missed opportunities

The frozen compiler credited exact evaluation on **34 of 48 images** at the 1,000,003-clock reset query. Fourteen images took the ordinary path for the full budget. Five of those fourteen pass an existing certificate when a diagnostic supplies the right region or changes the order of inspection. Nine exceed the controller's live-state budget at every possible returning PC.

These counts describe recognition on this corpus. The release ledger records 1,182,624 endpoint comparisons and 1,182,624 split checks across all 48 images. Elapsed time, compilation overhead and query latency require separate measurements. Several images share a generator and exercise related constructions.

## Coverage by family

| Family | Positive debit | Ordinary | Emitted exact plans |
| --- | ---: | ---: | --- |
| Borrow | 3 | 0 | 3 cascade |
| Carry | 3 | 0 | 3 cascade, 1 controller |
| Cellular | 0 | 2 | None |
| Event | 3 | 0 | 3 controller |
| History | 1 | 5 | 1 controller |
| Logic | 5 | 0 | 4 controller, 1 affine |
| Pulse | 2 | 1 | 2 cascade |
| Radix | 3 | 0 | 3 cascade |
| Recurrence | 4 | 0 | 4 controller |
| Tables | 5 | 1 | 5 controller |
| Wave | 5 | 1 | 5 controller |
| Wrap | 0 | 4 | None |

The compiler emitted 23 controller, 11 cascade and one affine plan. `packed_add_2` contains a cascade at PC 5 and a controller at PC 9. The ledger aggregates debit across the whole image. `feedback_shift` received the affine plan. `peak_hold` received the sole history plan. This corpus leaves the packed and stride exact backends unexercised.

## Five misses from selection and discovery

The diagnostic uses the first PC that repeats during reset execution as the reference header. It calls the frozen analysis routines independently, outside the production dispatcher. All PC values below use decimal notation.

| Image | PC | Live bits | Clocks per return | Evidence |
| --- | ---: | ---: | ---: | --- |
| `fractional_ticks` | 5 | 8 | 5 | The controller verifies all 256 phase and counter combinations. |
| `rotating_sum` | 3 | 8 | 5 | The controller verifies all 256 rotation and sum combinations. |
| `saturating_bias` | 5 | 4 | 8 | The controller verifies all 16 phase values. |
| `ring_rule_90` | 14 | 28 | 76 | The affine emitter accepts the seven-cell XOR map. |
| `ring_rule_150` | 14 | 28 | 111 | The affine emitter accepts the XOR map with the center cell included. |

[Region planning](../../layer4/packed_loop.h) claims each of the first three heads for a balanced kernel. Each fails the affine test on its arithmetic. The ordinary kernel keeps the plan slot. [Weighted planning](../../layer4/jit_compiler.c) skips occupied slots before trying the controller. Calling [controller_fill](../../layer4/controller.h) directly succeeds in all three cases with the original entry guards. A future planner could compare exact candidates before committing an ordinary kernel.

The two cellular programs traverse an unconditional path with jumps between blocks. The discovery routine requires at least one conditional fork. The diagnostic follows the actual path to its first return, records the same PC in both lanes at every level, and derives the entry constants. The frozen lowering and [affine emitter](../../layer4/linear_exact.h) accept both paths. A future discovery pass could admit unconditional cycles with a verified return. These five observations concern certificate availability. The frozen dispatcher gave all five zero credit. A new implementation would still need full endpoint, accounting and interruption tests on fresh images.

## Five history misses

The frozen controller enumerates at most 16 input bits. The table gives the minimum width across all 256 possible starts with a syntactic return. Each reference header at PC 3 already attains that minimum. All five have fixed paths. Passing those paths directly to the affine emitter also fails. The diagnostic counts at most 60 input bits in their lowered circuits, within the 64-input limit. Arithmetic and its carries defeat the emitter's XOR-only test on retained fields.

| Image | Minimum bits | Clocks | Source of state and possible next step |
| --- | ---: | ---: | --- |
| `rolling_sum` | 20 | 19 | Phase, three samples and U remain live. The quantity U minus the three-sample sum modulo 16 stays invariant. Preserve this offset for arbitrary starts and regenerate the queue from phase. |
| `delayed_difference` | 40 | 37 | The controller keeps phase and nine delayed samples. A phase jump followed by ten ordinary rounds would flush all incoming samples and rebuild the difference output. |
| `lagged_add` | 28 | 27 | Seven delayed nibbles feed an additive recurrence. The two taps and bias define an affine map over integers modulo 16. A matrix power in that ring could advance the queue. |
| `lagged_xor` | 60 | 49 | Fifteen delayed nibbles feed an XOR followed by addition of nine. The addition introduces bit carries. Any smaller representation needs a proof for this mixed operation. |
| `smoothing_stages` | 48 | 125 | The ramp and eleven filter states interact through truncated shifts and sums. Discarding old values requires a bound on how long differences can persist through the stages. |

The cascade verifier requires local updates to separate driving digits. Queue shifts, delayed reads and neighboring filter updates couple those fields. A controller that enumerated the full 60-bit projection of `lagged_xor` would need $2^{60}$ entries before building any powers. The smaller representations above give specific proof obligations for future work.

## Four address-wrap misses

All four images use all 256 bytes. The planner proposes destinations of negative relative branches. The first three programs have zero such targets. `split_prologue` supplies one at PC 252. Its jump from PC 251 to PC 0 has displacement +5. Each controller projection needs at least 68 bits, including all sixteen RAM nibbles and one accumulator. The controller rejects that width before checking its 255-clock return limit. The clock observations below independently test that second constraint.

| Image | First reset return to PC 0 | Additional evidence |
| --- | ---: | --- |
| `weighted_ring` | 256 | A direct path exposes 68 inputs to the affine emitter. Each new value depends on the previous neighbor. The Gray output contributes to a running sum. |
| `overflow_bank` | 224 | The two balanced visits per cell take seven clocks each. Direct balanced lowering exposes 66 inputs, above the 64-input limit. |
| `pattern_bank` | 249 | Conditional mask injection changes the path length. Starting at PC 0 with RAM `0x0004044044004004` and other fields zero yields a 256-clock return. |
| `split_prologue` | 256 | Direct lowering exposes 68 inputs. The accumulator feeds later cell writes, and the single negative target also needs 68 controller bits. |

A search over control-flow cycles could discover wraparound entries independent of displacement sign. Length 256 needs a wider cost representation or a proved encoding. The two bank programs also suggest a separate decomposition. For each RAM cell, compose its two visits into a local transition on 16 values with a clock charge and a contribution to the common accumulator. Each visit reads its own cell and constants. The accumulator feeds neither the cell nor the branch. Summing those contributions and charges across cells would preserve whole-round behavior. A reconstruction suffix would still need to recover scratch values, flags and partial-round stops.

## Reproduction and scope

Run the following command from the processor root.

~~~sh
python3 -B experiments/v3.6/blind_review.py
~~~

The [driver](blind_review.py) checks the held-out digest, the frozen include and compiler file hashes, and the identity of every [release result](results/blind.jsonl). It compiles the [diagnostic](blind_review.c) in a temporary directory. The diagnostic inspects every target for packed carry, cascade, stride and controller certificates. The fourteen misses produced zero packed carry, cascade and stride acceptances at those targets. The three occupied heads supplied the sole controller acceptances.

The output gives the controller mask, minimum width across returning PCs and minimum across proposed targets. A minimum of 85 denotes an empty set. The `claimed` column reports the length reserved by balanced planning. The `inputs` column counts input bits reaching changed outputs after lowering. The `period` column measures full-state repetition in clocks from a reset trace with equality checks. Zero means the first 131,072 states contained no repeat. That happened for `lagged_xor`, `weighted_ring` and `split_prologue`. Observed reset periods give no guarantee for perturbed states. All diagnostics took place after the release results and leave the frozen compiler and original images intact.
