# Direct clock decoder

From this directory run `make check` to verify the compiler manifest, execute the deterministic controls and reproduce [results.json](results.json) from [SEED](SEED). See the [proof](Proof.md) and [predeclared protocol](Protocol.md).

## Held-out results

The compiler and generators were frozen at `e1df8ad09d9b9e6efd868bba04a2b8f38bf6a2ed`. A single fresh seed produced 28 distinct ROMs across seven known families. Both initial profiles of every ROM passed under forced rank selection. A second execution reproduced the results file byte for byte.

| Family | ROMs | Endpoints | Wide queries | Public stops | Peak local comparisons | Peak weight inspections |
|---|---:|---:|---:|---:|---:|---:|
| Bridge | 4 | 248 | 136 | 0 | 65 | 99 |
| Store | 4 | 248 | 136 | 0 | 65 | 99 |
| Mesh | 4 | 248 | 136 | 0 | 62 | 96 |
| Public | 4 | 296 | 142 | 182 | 41 | 68 |
| Funnel | 4 | 248 | 133 | 0 | 60 | 93 |
| Basins | 4 | 248 | 133 | 0 | 56 | 90 |
| Selective | 4 | 296 | 148 | 180 | 46 | 76 |
| **All** | **28** | **1,832** | **964** | **362** | **65** | **99** |

Every endpoint agreed with frozen Feedback on the architectural state, elapsed clocks, completed returns, partial clocks, publication mask and per-wire counts. Of these, 1,065 stopped partway through a return. Queries included adjacent clock budgets above 2^1024. The peak of 16 local searches, 65 local comparisons and 99 weight inspections reached the proven decision bounds. No request used a whole-horizon search. Scalar replay stayed within one return.

The Python cumulative-distance oracle checked 1,040 endpoints in Bridge, Store, Mesh and Public. It detected all 768 deliberate answer corruptions. Across the seven families the Python scalar interpreter checked 672 short elapsed intervals. Dense replay checked 356 extensions of wide clock requests by 127 clocks. These sets overlap. The fixed controls added 5,440 comparison cases and 12 refusal cases.

## Scope

The decoder handles single continuing inputs with locally convergent lower paths. Funnel exercises several many-to-one maps per ROM. Basins exercises different terminal cycles in one specialization. Selective exercises input-dependent publication combined with many-to-one maps. Absolute wide endpoints on these three families use Feedback as the reference. Feedback and Context share aspects of trace inference, and interval replay checks local consistency. This campaign measures accuracy and decision counts on the declared generators. It supplies no random-ROM acceptance estimate or wall-time speedup.
