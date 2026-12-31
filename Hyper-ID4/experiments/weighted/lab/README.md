# Weighted execution lab

Commit `acfe566` froze the [protocol](Protocol.md), both drivers, compiler and reference code. After checking the [manifest](../FROZEN.sha256), we drew the [seed](SEED) once and ran the first sample. Python 3.12.16 and Node 24.24.0 ran on one pinned logical CPU. Reproduce from this directory with `(cd .. && sha256sum --check FROZEN.sha256)`, then `make check`. The primary checks compare both JSON files byte for byte. The seed has local custody. The eight families and their distributions were known during development.

## Fresh results

All 3,024 requests agreed with the independent expectations across 80 boards and 156 distinct ROMs. Each policy received the same 1,512 requests with its own plan per board. The [record](results.json) contains the input and answer digests, analytical parameters, observed branch costs, scalar oracle statistics and forced work totals. Python aggregates device clocks using exact integers. Some totals exceed the safe integer range for a JavaScript JSON reader.

* 1,952 clock requests were split at an interior deadline. All 752 round results were checked again by elapsed clocks. These include 84 partial stops with 12 cuts.
* The 20 history programs and four two-digit cascades supplied 384 clock requests and 96 round requests above 65,536 elapsed clocks across both policies. The largest budgets were 2^48 clocks and 2^40 rounds. Each history showed three traversal lengths. The twelve cascades showed two to four lengths per program.
* All 1,760 deliberate corruptions of result records were rejected. The scalar network checks included 58,310 conflicting mixed writes, 82,303 transfers matching multiple trigger bits and 81 queries with simultaneous public devices.

The table covers primary forced requests. A positive request asks for at least one clock or round. Each such request used weighted work. A completed call reached at least one round boundary. A reuse call consumed a cached rule. A composition call built at least one rule by joining two prior rules. The columns overlap.

| Family | Calls | Positive | Completed | Reuse | Composition |
|---|---:|---:|---:|---:|---:|
| History | 500 | 460 | 420 | 400 | 62 |
| Counter | 244 | 220 | 196 | 181 | 66 |
| Absolute PC | 128 | 112 | 64 | 40 | 24 |
| Backedge | 128 | 112 | 80 | 41 | 45 |
| Barrier | 128 | 112 | 28 | 8 | 14 |
| Feedback | 128 | 112 | 76 | 60 | 39 |
| Mixed | 128 | 112 | 78 | 36 | 36 |
| Public | 128 | 112 | 23 | 0 | 14 |
| Total | 1,512 | 1,352 | 965 | 766 | 300 |

The calls share caches with split and inverse checks. Forced execution permits a handoff to Dispatch. The totals describe correctness coverage on this schedule. Separate [timing trials](../bench/Protocol.md) study compilation cost.

## Prior sample

The [Projection replay](projection.json) reproduced both archived digests on 856 requests, 76 boards and 169 distinct ROMs. Forced weighted work occurred on all 780 positive requests. Among the 80 positive carry queries, 64 reached a round boundary and 38 reused a cached rule. Among the 80 positive unequal queries, 63 reached a round boundary and 14 reused a cached rule. Folded clocks were recorded on 38 carry and 15 unequal requests. Folded work can include period replication and Dispatch work during handoff.

## Supplemental controls

These controls sit outside the frozen primary protocol. Run `make -f extra.mk check` to reproduce the [guard sweep](guards.txt) and [fault detections](faults.txt).

[guards.py](guards.py) builds every possible one-byte ROM tile, with zero wires and watches. Each operation advances one clock and returns to the tile phase. For each opcode, enumerate every combination of the nibbles read by that instruction. These include both operand registers when distinct and all sixteen old flags when preserved in part or used for control. The Python CPU evaluates both initial states. A second, signed-integer arithmetic model checks the result and flags for opcodes 1 through 8.

The first call starts at PC 255. It sets each write-only destination to the value about to be written. The second starts at PC zero, preserves the read fields and complements every other nibble. Require a cache reuse on the second call and compare the complete architecture each time. This exercises retention of writes whose value happened to equal the old value during compilation. The sweep covers 174,256 input pairs and 348,512 one-clock outcomes. Scope is one instruction at a time with translated PCs and the specified operand domain.

[faults.py](faults.py) copies the compiler and its dependencies into a temporary directory. The clean compiler must match the Python scalar oracle on all 62 probes. Each of eleven single-source changes must then produce a wrong answer on designated probes. The script requires successful exit and matching result shape. A crash, a missing mutation site or an unchanged answer fails the check.

The probes disable RAM read dependencies, remove cached writes, omit PC or transfer updates, corrupt composed clocks and counts, corrupt period clocks and counts, drop public bit 63, reverse conflicting assignments and misreport a 256-clock cut. The period control deliberately alternates between four and five clocks by complementing a digit and testing zero. Two stores fire in nine clocks. The first compiler mutant that omits a read is tested by changing the RAM between queries. The [log](faults.txt) reports the number of mismatches for each change, followed by the zero-based index and differing fields of its first wrong answer.
