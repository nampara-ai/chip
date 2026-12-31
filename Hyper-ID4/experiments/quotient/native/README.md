# C17 cross-check of the exported decision graphs

This is supplemental verification after the [recorded draw](../lab/README.md). Run `make check` with GCC, Node and Python from this directory. [Input regeneration](inputs.py) requires 32 distinct ROMs and checks their digest and seed against the study. The [emitter](emit.js) serializes the actual diagram roots, decision edges, terminal classes, map vectors and windows. The [C checker](check.c) uses the independent C17 [scalar instruction implementation](../../../include/id4_state.h) and the observation and delivery logic adapted from [Context](../../context/native/check.c).

Release and AddressSanitizer plus UndefinedBehaviorSanitizer builds agreed on [the full totals](checks.txt). The [emitter counts](input.txt) give a second accounting of the sample.

| Check | Count |
| --- | ---: |
| ROMs including the eight earlier controls | 32 |
| Initial profiles | 64 |
| Retained decisions | 10,880 |
| Interned terminal classes across all stages | 26,144 |
| Symbolic destination maps | 37,203 |
| Distinct reached (class, map destination, input) triples | 46,712 |
| Concrete local input positions | 1,959,680 |
| Local row executions | 2,351,840 |
| Executions changing at least one earlier digit | 312,660 |
| Windows | 2,996 |
| Windows starting beyond the safe integer range | 2,021 |
| Publication windows | 60 |
| Total scalar ticks | 42,645,284 |

Every stage starts with the masks derived by C from the preceding scalar continuations plus all 16 local inputs. The checker compares masks and product, traverses the exported decision graph for each concrete vector, and reads each transformed nibble from its own original value. It executes the original ROM to the next stage or return, checking the first cut, cost, exit PC, all registers, flags, complete RAM, publication presence and each transfer count. Every retained decision and class must be reached. Every possible local input combination is checked at least once. The first visit to a class also sweeps all 16 incoming flag words, paired with a permutation of scratch values. Later untracked RAM cells vary. This samples the scratch and untracked dimensions. The checker covers all reachable map entries under these programs' incoming domains. The compiler's count of attempted decisions also includes branches that collapse to one child.

The [damage tests](damage.py) change 96 fields individually, including a decision edge, a symbolic map value, masks, first-stage row outputs, the high public bit and window counts. The checker must reject each mutation at the affected position. The windows include deadlines up to 65,537 ticks from program start and short scalar checks around distant clock and return endpoints. A window starting from a supplied state checks its local continuation. The [Python oracle](../lab/oracle.py) separately tests absolute placement at large deadlines.
