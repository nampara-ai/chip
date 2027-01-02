# Interleaved words

Run `node trial/check.js <32-hex-key>` in the Invariant directory with the native worker built. The development key is 32 zeros. Freeze the driver and compiler before drawing the evaluation key. Preserve the complete JSON line for each key. A failed assertion or exception exits unsuccessfully and identifies the case on stderr.

The driver uses the public Batch, Invariant and Mosaic machine descriptions and black-box API calls. Its generator and reference use Node built-ins. For case i, draw j uses the first four bytes of SHA-256 of the UTF-8 string `lowercasekey/i/j` as an unsigned big-endian integer modulo the requested bound. Both indices start at zero. Sampling includes this small modulo bias. SHA-256 digests cover newline-terminated compact JSON records in generation order with BigInts encoded as decimal strings ending in n. The declaration record includes the graph, entry, period and all queries. The answer record includes the seven complete reference results for each case, including refusals.

## Population

The 48 cases rotate through four families with twelve cases per family. Two empty-payload clocks and one receiver each have two to four cyclic rows. The receiver has two coupled digits, with the first feeding the second through an odd coefficient. Wire selectors use divisors 2 through 6. Entries vary the controller, age, payload, large round and pulse offsets, absolute time and counter offsets. Every entering row emits. Half of each family forces all three first completions at tick one, with both external sources selecting wires. The remaining entries sample legal ages.

Each first digit receives three words. Two come from one source at different selector phases. One comes from the receiver. Each word applies a random invertible sequence, adds eight, undoes the sequence, then adds a random digit. Addition of eight toggles the high bit and commutes with every ADD and XOR on a nibble. This constructs many reducible words. The program randomly merges both digit streams in order with an initial write to each digit, separating members of the first word.

| Family | Second digit |
| --- | --- |
| inverse | An independent invertible sequence around the high-bit toggle and a final addition. |
| overwrite | Random actions before and after SET. The next row discards the old second digit. |
| residual | An irreducible permutation. The next row discards the old second digit. |
| barrier | Two reducible words separated by an irreducible permutation from a different phase or source. Rows preserve dependence on the old second digit. |

For an irreducible permutation f, the generator rejects samples equivalent to ADD or XOR with operand f(0) by testing all sixteen inputs. Each sampled operation is invertible, so the permutation cannot equal a constant.

## Independent reference

Let L be a sampled integer from 5 through 9. Each controller takes L or 2L ticks for a lap. After H = 120L ticks every controller returns to the entering row and age, even from a partial row. Each makes 60 or 120 laps. The additional pulse count is divisible by every selector divisor since 60 is divisible by 2, 3, 4, 5 and 6. The next H ticks therefore repeat the same row and selection schedule.

The reference advances single ticks using the original rows and wires. It applies all row completions, tests the incremented source pulse counts plus phase, then applies selected actions in declaration order and increments their individual counters. At H-tick boundaries the only varying inputs affecting future payloads are the two receiver digits. There are 256 pairs. The first repeated pair determines a lead and cycle. To answer a long query, divide the whole H-block count after the lead into cycles and remaining blocks. Retrieve the stored state at the lead plus remaining blocks, add the full cycle count times each observed counter difference across the cycle, and execute the trailing ticks. Time, rounds, pulses and wire counts all use BigInt. Calls and clocks stay fixed. A watched query executes individual ticks through the complete first watched batch or deadline.

## Checks and scoring

Every case checks a detached certificate and requires rejection after individual changes to a table, reduced operand and group membership. Native and automatic execution must match the complete reference state and hit for zero ticks, one tick before the first watched pulse, the exact deadline and H plus 0 through 70 ticks. For each accepted feedback law, repeat those four queries and add an unwatched duration of 10^18, an unwatched duration of 2^3072 plus 0 through 99999 ticks, and a watch with a 2^3072 deadline. Compare both the original and independently reloaded laws and require the feedback route. Check automatic execution on all three additional queries for accepted cases. Also require rejection of separate mutations to the embedded relation and inner program.

Report acceptance over all 48 cases, per-family totals, each refused index and reason, and completed checks. Refusals receive no long-horizon credit. Any result mismatch fails the run. These small periodic schedules allow exact finite enumeration and can admit several compiler strategies. The score measures observable behavior and proof handling across this population. It makes no claim about the internal strategy, speed or unbounded schedules.
