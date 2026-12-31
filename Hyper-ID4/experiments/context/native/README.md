# Native cross-check

This additional verification followed the frozen draws. Run `make check` here with GCC, Node and Python. [Inputs](inputs.py) regenerate both studies from their recorded seeds, reject duplicate byte arrays across the combined set, and verify the two sorted ROM digests. [Emitter](emit.js) requests certificates and local windows from the frozen engine. [Checker](check.c) adapts the [Feedback C harness](../../feedback/native/check.c) to reconstruct the set of handoffs and check continuation indices. It uses the C17 [scalar instruction implementation](../../../include/id4_state.h) and a separate watch and wire evaluator.

The [input totals](input.txt) cover 68 unique ROMs and 136 profiles. That includes 64 forced Context, 56 forced rank, and 16 fallback profiles. The release and AddressSanitizer plus UndefinedBehaviorSanitizer builds agreed on [checks.txt](checks.txt).

| Check | Count |
| --- | ---: |
| Incoming context vectors, summed over stages and profiles | 13,332 |
| Stages with several incoming vectors | 960 |
| Local rows | 213,312 |
| Rows that continue into a later stage | 13,212 |
| Row executions | 3,412,992 |
| Row executions changing an earlier digit | 388,480 |
| Scalar windows | 5,383 |
| Windows starting beyond the safe integer clock range | 3,424 |
| Windows ending in publication | 160 |
| Total scalar instructions including rows and windows | 60,741,515 |

Each local row runs under all sixteen input flags. A permutation pairs each flag value with one scratch input, cycling through the sixteen available inputs. Unvisited RAM varies with the execution index. For every activation the checker steps through the first return or load of a new digit. It compares the exact cost, registers, flags, exit PC, RAM, untouched cells, public occurrence and each ordered transfer count. At every stage, it deduplicates the continuing vectors in encounter order and verifies their declared indices and the next stage's entry vectors. The first sixteen rows supply a positive prefix check in the [damage test](damage.py). Sixty single field changes in windows, headers, rows and a continuation index each triggered rejection at the affected window or row.

Windows include complete ordinary runs, differences across long clock queries, both sides of large return boundaries and approaches to publication. Window checks stop at publication after applying all simultaneous deliveries. They verify local consistency from the supplied start state, including the number of completed rounds and the partial clock count on accelerated profiles. The absolute placement of distant endpoints depends on the [handoff](../lab/README.md) and [rank](../rank/README.md) studies. The row tests sample combinations of incoming flags, scratch and unvisited memory. They share the architectural specification and the boards emitted by the front end.
