# Replication after input normalization

The [first study](../README.md) used data records with ordinary enumerable fields. A later JavaScript input audit found that cloning an object could drop inherited or non-enumerable predicates. That changed the first observed clock on a valid descriptor. The [regression witness](../../tests/inputs.js) covers this defect and the revised snapshot logic directly.

The second freeze at 50d2ff1 includes the new snapshot implementation and the [same primary protocol](../Protocol.md). After verifying the [manifest](../../FROZEN.sha256), we sampled [one fresh 256-bit seed](SEED) and retained the entire first [result](results.json). Both draws use known generator families under local custody. Reconstructing the ROM bytes from both seeds produced 126 distinct images across the two studies. Their generators and reference implementations are shared.

## Second draw

All 2,118 direct replies on 63 new programs matched. The six positive families contributed 48 boards and 1,968 replies, all through Cascade. Fifteen additional control boards gave 30 Cascade replies and 120 correct fallbacks. The preflight gate suppressed zero requests. The scorer checked 576 measurement inversions, 80 split calls, 35,712 local instruction paths and 918 complete short scalar executions covering 71,756 guest steps. All 1,008 deliberate answer corruptions were detected.

Each quiet program reached both 2^40 completed rounds and 2^48 guest clocks on two input profiles. On the public programs, both profiles stopped on the first visible event under either large budget. The 128 visible replies include deadlines at the store on clock 439,804,651,099, with publication bits nine and 63 raised together.

All eight dense programs had sixteen stages with full sixteen-state local periods and odd continuation counts. As in the [period argument](../README.md), the RAM period is 2^64 completed rounds. The first input profiles used three through thirteen continuations per cycle at every nonterminal stage. Across both profiles, the 2^40-round queries cost 7,930,879,866,436 through 21,628,050,802,267 clocks. The last digit received 22,338 through 292,759,556 visits. Other families included local periods of three, five, six and ten and every transient length from zero through fifteen.

Run `make check` here with Python 3.12 and Node 24. The target verifies the second freeze and compares the regenerated record byte for byte. The [original oracle](../reference.py), [scoring driver](../study.py) and [engine runner](../run.js) remain unchanged. This replication uses a fresh sample of ordinary descriptors. The specialized input tests above establish coverage for inherited and non-enumerable fields.
