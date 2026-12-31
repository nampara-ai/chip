# Projection verification laboratory

[Protocol](Protocol.md) · [Generator and independent reference](draw.py) · [Compiler driver](run.js) · [Seed](SEED) · [Primary results](results.json)

The local freeze at c715b93 preceded one new draw of 76 networks with 169 distinct ROM images. The seed selects the actual addresses, encodings, data, masks and wiring within the declared families. The primary draw was reproducible byte for byte. These are correctness trials. Timing has no pass threshold.

## Findings

Every one of the twenty history configurations recovered the intended recurrent width of four bits per device. The compiler found the period of the instruction tile, either 16 or 32 clocks. Four configurations tested each history depth from one through five. The five-level examples retain five distinct previous digit values in architectural memory. Reconstruction generated every digit correctly through the maximum deadline of 281,474,976,710,656 clocks.

The two policies passed 1,712 full comparisons, including 200 distant answers, and 1,208 additional split checks. Python executed 828,695 device instructions for ordinary programs, 249,769 for direct arithmetic preflight and 2,877 for the arithmetic tails. The 616 ordinary requests yielded 444,917 transfers, 101,278 destination updates with concurrent assignments and all three delivery modes, 51,624 transfers activated by multiple bits and 41 simultaneous public stops. Each of the 56 public stops exercised a high hit bit together with another bit on the same device. The record checker rejected 1,200 deliberately damaged answers.

| Family | Forced calls | Calls with generated work | Calls including folded clocks |
| --- | ---: | ---: | ---: |
| Shifted history | 240 | 180 | 120 |
| Balanced branches | 88 | 47 | 16 |
| Absolute PC | 88 | 9 | 15 |
| Backward jump | 88 | 64 | 18 |
| Irregular carry | 88 | 0 | 0 |
| Public | 88 | 25 | 0 |
| Single modified tile | 88 | 9 | 4 |
| Unequal paths | 88 | 0 | 10 |

The counts include zero and short requests. A forced request asks the compiler to attempt projection. The previous execution path handles a refusal or a partial interval. Folding includes repeats found on that path. A single query can contain both generated work and folded work. The carry and unequal-path programs executed entirely on the previous path. Every distant forced request used both generated and folded work.

## Supplemental fault injections

[Source mutations](faults.py) · [First divergences](faults.txt)

The targeted controls were collected separately from the frozen draw. The checker first requires 90 correct answers from an unmodified copy. It then changes one compiler operation at a time in a temporary directory. Each change must produce an actual discrepancy in time, state, event masks or route counts. Syntax failures and crashed processes fail the test. The transcript records the first mismatching family, zero-based board and query, and the differing output field. The eleven changes cover a shortened history tail, multiply-count error, lost carry, suppressed publication, reversed assignment priority, unsafe PC equivalence, reversed branch, inverted flag condition, wrong PC stride, omitted flag test and duplicated multibit activations.

In development, dropping a flag condition survived the all-zero seed's selected branch cases. The supplemental isolated pair now executes a watched load with both possible zero-flag outcomes. The watch permits the nonzero value. The expected firing counts are zero and 2,048. In the fresh run the omitted test produced an erroneous count on the zero input. In earlier development a width error in the branch generator produced unequal path lengths in the intended balanced family. Coverage counters exposed the fallback and we corrected the generator before the freeze. The arithmetic preflight also caught an incorrect argument order in the draft ALU oracle, corrected before the freeze.

## Supplemental native emission

[Native driver](native.c) · [Fixture builder](native.py) · [Native record](native.json)

For the twenty history networks and all balanced branch, public and backedge networks, feed the drawn descriptors and initial states into the frozen C emitter, using the whole-network option. The emitted functions, machine descriptions and deadlines form a temporary C17 build. Expected answers stay in the Python process. After each generated prefix, the C driver handles the remaining clocks using the scalar C ISA and simultaneous deliveries through the first visible hit. It rejects any tail longer than the compiled interval. Every full state, hit mask, elapsed time and 64-bit firing count must agree with the Python reference. Native recovery uses the same twelve requests on each history network and eleven fresh cuts from the starting state on each of the other networks. This control covers the emitted whole-network kernels for those configurations. The C driver uses the runtime's scalar instruction semantics and its own final-clock delivery loop.

The release and sanitizer builds returned identical results across 504 queries on 44 networks, covering 1,042 complete device states. There were 44 public stops and 60 queries with a wire count above the 32-bit unsigned maximum. The largest single wire count was 17,592,186,044,416. During development GCC rejected a mistaken state argument to the RAM helper in the supplemental tail harness. The corrected call passes its packed RAM field. The frozen compiler stayed unchanged.

## Reproduction

From this directory on Linux with Python 3.12, Node.js 24 and GCC 14 run

```sh
make check
make -f extra.mk check
```

The first command replays the frozen draw. The second runs both supplements. Use the faults or native target of extra.mk to select one. The native verification compares optimized release and address plus undefined behavior sanitizer transcripts, with leak detection disabled. The Python replay recomputes the digest and validated summary. Build products stay outside this directory.
