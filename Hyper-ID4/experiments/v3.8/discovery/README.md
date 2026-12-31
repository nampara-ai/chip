# Graph discovery and fixed-cost controls

These development and archival checks accompany the v3.8 graph planner. The fixed controls were public v3.7 inputs. The fresh v3.8 campaign has its own protocol and denominator.

## How the compiler chooses a loop

Every byte in the padded ROM is a potential program counter. For each PC, compute the fallthrough and taken successor for a conditional, the target for an unconditional jump, and the fallthrough for every other instruction. Deduplicate equal successors. All addresses wrap modulo 256.

Let R be the Boolean adjacency matrix with a row for each PC. For k from 0 through 255 perform

$$
R_{ij} \gets R_{ij} \lor (R_{ik}\land R_{kj}).
$$

Before the first step, each edge denotes a nonempty path with no internal vertices. After step k, a path can use vertices 0 through k internally. A shortest such path either avoids k internally or splits into two nonempty pieces at k. Each piece avoids k internally. Conversely each successful conjunction supplies those two pieces. The selected row and column are unchanged by the update, so the in-place bitset implementation has the same effect. For a path from a PC back to itself we use a shortest **nonempty** return. Initializing the diagonal with ones would spuriously admit every acyclic PC.

Consequently the diagonal enumerates all cyclic PCs of this graph. Distinct PCs share a strongly connected component precisely when both directed reachability bits are set. The representative is the smallest PC in each component. An outgoing edge to a different component makes that component open. The closure uses 256 rows of four 64-bit words, or 32 KiB temporary storage.

The candidate order gives priority to components reachable from reset, then to entry PCs, joins, explicit jump targets and interior PCs. First arrival in up to 256 reset instructions breaks ties, followed by numeric PC order. All cyclic PCs remain in the list exactly once. The reset trace can propose guard values for read-only registers. The generated code compares the live register values at dispatch. The compiler also marks a selected header as an explicit dispatch boundary, including fallthrough destinations in the middle of a straight-line block.

Each planner has its own acceptance conditions. Balanced and whole-flow lowering require closed components. Weighted controllers, cascades and strides consider entries, joins and explicit targets. A controller with fewer than 13 projected bits can precede stream discovery. The full-flow stream pass checks closed components containing a load and a conditional, including alternate interior headers. It permits a second affine route when the constant term equals the positive maximum length, every variable weight is zero and the affine proof succeeds. The module accepts at most one stream, with at most one installed region per component. A failed proof leaves ordinary execution available. The graph is an overapproximation because branch predicates may constrain reachable paths. Its enumeration guarantee concerns the static graph.

## Checks

[check.c](check.c) independently reconstructs edges by executing the scalar ISA at each address with both conditional flags clear and both set. It computes reachability with a separate breadth-first search from each PC. It checks every candidate, every ordered pair of PCs for component agreement and every component's closure. The 256 offset permutations place each opcode at each PC once, supplemented by eight uniform images and two hand-assembled controls. The controls exercise a reset jump into a guarded loop returning exclusively via forward jumps and wraparound, and two disjoint balanced regions reachable by different initial flags.

Release and address/undefined-behavior instrumented builds each agreed on 266 graphs and 17,209 cyclic PCs. Four generated modules produced 165,892 matching direct endpoints and 165,892 matching split endpoints, including all PCs and legal flag values. The test required positive analytical debits in 770 calls and zero debits in 83,202 calls. The latter include native execution and deliberate register guard misses. The sanitizer instruments the host-side planner and harness. The generated shared objects use the normal runtime compiler. Leak checking was disabled.

[fixed.py](fixed.py) checks both serial fixed-price controls from the archived [v3.7 set](../../v3.7/unseen.json) using the frozen v3.8 driver. [walk.c](walk.c) enumerates the fixture's independent scalar recurrence until its first return, then walks the requested positions in increasing order. The reference uses the published lane order and feedback mask. The optimizer receives the ROM image. Each requested prefix is reduced by the measured core period. For stops at least one return beyond setup, inject the core one return before the final complete boundary and execute the final return and tail with the [Python scalar CPU](../../../reference/ID4-3G/verify/id4.py). In these two controls, each register consumed by the body is assigned before use. The wrap control resets flags with a self-subtraction. In the other control the overflow flag remains at its reset value while the shifts and logic refresh the other flags. RAM outside the listed lanes stays at reset. Short prefixes use the scalar CPU directly.

| Archived ROM | Layout | Cost | Core period | Reset stops | Split calls | Edited starts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| unt_21serial19 | Forward wrap | 104 | 458,745 | 688 | 688 | 256 |
| unt_22serial30 | Jump relay | 132 | 2,088,705 | 802 | 802 | 256 |

The reset set includes every stop through three returns, one billion and one trillion clocks, every residual position near the unsigned 64-bit maximum and seeded 64-bit requests. The script also checks the state at every split point and the debits at the maximum. Edited starts use a short direct scalar reference from each of the 256 possible PCs. [fixed.json](fixed.json) stores the sampled result digest, accounting and endpoint examples in PC, packed registers, flags and RAM order.

## Reproduce from Hyper-ID4

Run with GCC, Python 3.12, assertions enabled and a temporary directory that permits execution.

```sh
set -eu
d=$(mktemp -d)
p=experiments/v3.8/discovery
gcc -std=c17 -O3 -I. -Wall -Wextra -Wpedantic -Werror "$p/check.c" -ldl -o "$d/check"
"$d/check"
gcc -std=c17 -O1 -g -I. -Wall -Wextra -Wpedantic -Werror -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all "$p/check.c" -ldl -o "$d/check-san"
ASAN_OPTIONS=detect_leaks=0:halt_on_error=1 "$d/check-san"
python3 -B "$p/fixed.py" > "$d/fixed.json"
cmp "$d/fixed.json" "$p/fixed.json"
```
