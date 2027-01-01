# Post-freeze campaign

Freeze the compiler, [image generator](images.py), [requests and scorer](study.py), [driver](run.js), native verification, build files and protocols together. Use 64 zero digits for development. After verifying the freeze, draw 32 bytes once from the operating system and store them as lowercase hexadecimal in SEED. Run the following commands here. Preserve the first draw and every failure. Report all configurations and keep timing separate.

```sh
python3 -B study.py "$(cat SEED)" >results.json
make check
```

The four generator families and intervention pattern are known during development. The draw chooses the actual programs, data and wiring. Construct eight 256-byte ROMs per family and compare exact bytes for uniqueness across these 32 images and the [276 previous images](../../weave/lab/study.py). Each ROM runs quietly and with publication enabled. Retain the seed, per-image hashes, ordered input and response commitments, and aggregate work. The [C17 verifier](../native) consumes another emission of the same committed answers.

## Program and bound

Six RAM cells hold a marker, two lossy histories, two conditional gates and a phase. Each history digit applies an XOR before or after a one-bit shift. The shifts have opposite directions. Both history updates execute on every return in early programs. In split programs one history updates when the first gate continues. Randomize instruction padding, branch spacing, cell order, addresses, constants and delivery payloads. Half the programs cross address 255.

A gate adds the odd value f in {5,7} or subtracts 16 − f. Both operations advance by f modulo 16. Their carry conditions agree on the sixteen inputs and continue exactly on unsigned wrap of this addition. Therefore each gate continues within four visits. Both start at zero, so the first terminal visit occurs on return ceil(16 ceil(16/f) / f), either 7 or 13. This gives the initial shift differences time to disappear. Check the actual matched states immediately before this visit in four pairs of independent scalar walks.

The terminal increments phase by an odd step, then rewrites the five earlier active digits via simultaneous deliveries, including competing SETs, XOR and ADD. A shadowed SET reads a marker. Every final value depends on the current phase and fixed parameters. R0 and flags at the return can be determined from this phase because its odd-step predecessor is unique. Other RAM digits persist. The phase repeats after sixteen such increments. The seventeenth terminal visit therefore repeats the state of the first. Each terminal visit requires at most sixteen returns, giving an upper bound of 272 returns. The public variants stop at a selected phase with bits 14 and 63 tied, including the resulting XOR delivery. All variants use 17 wires.

## Request sequence

Use 15 starts for each board. Four starts differ from the base solely in a preserved RAM digit. Three alter one or both histories. Two use a different initial marker with and without a history change. The final five combine distinct phase changes with edits to passive RAM, flags and scratch data. Require every original start to be distinct. Verify the first four passive translations along the full scalar return histories.

Use a fresh plan for each of the following configurations. All three use automatic execution, four retained roots and 52 slots. Four independent quiet paths would need up to 72 slots.

| Configuration | RAM projection | Adaptive graph |
| --- | --- | --- |
| auto | on | on |
| unprojected | off | on |
| fixed | off | off |

Each of the 192 plans receives the same schedule for its board. The 187 requests per plan include 16 small requests, 25 large requests interleaving edits and hot revisits, eight boundary tests per initial state and 13 further pairs alternating large with one-return requests. Large calls alternate by schedule position and ROM ordinal between clocks and returns above 2^1024. Boundary tests use the ordinary maxima of 2^48 clocks and 2^40 returns, and windows one unit before, at and after a deadline in both clock and return coordinates. The quiet deadline begins a scalar lap after at least 2^475 repeats. The public deadline uses the exact hit clock or the first requested return interrupted by that hit.

## Independent checks

Build one [scalar tape](../../weave/lab/study.py) per start using the separate [instruction and delivery model](../../confluence/lab/scalar.py). Cross-check the first 47 clocks against the [reference CPU](../../dispatch/lab/campaign.py). Reduce long queries using only a directly observed full-state repeat and per-wire deltas. Replay residual instructions. Compare every complete state, elapsed clock, full and partial return count, public hit mask and ordered transfer count. Require the correct numeric type and scalar plus summarized work equal to elapsed time. A fallback outside the two declared routes fails this panel.

Independently reconstruct the normalized starting labels, graph serials and sliding window frequencies from requests. Check reported residency, restorations, slot changes, evictions, parent depths, pin counts, capacity and scalar preservation of the graph. For each retained route replay the eviction order using a separately reconstructed list of leaves and the observed parent of that route. Check the frequency-weighted replacement cost for adaptive admissions. On bypass require preservation of unrelated entries. Record the policy's admission and search choices. The slots total sums occupied slots after every request. It is a storage exposure measure with units of slot-requests. Successful checks establish consistency of reported decisions and exact results on these inputs. They give no optimality guarantee for the decisions.

On four requests per plan damage every field independently, including each RAM cell and each transfer counter. At another request change reported evictions, pin count and slot usage in separate negative controls. Require rejection of each mutation. Across the panel require evictions and resident hits in every configuration, projection and scalar routing under the default configuration and actual search comparisons under the fixed graph. Reproduction compares the complete regenerated report byte for byte.
