# Timed affine machines

Run `node tests/machine.js` from the Mosaic directory with Node 24. This module runs entirely in JavaScript.

```js
const {machine}=require("./web/machine.js");
const m=machine({kind:"machine",width:1,rows:[
  {next:1,delay:3,emit:false,matrix:[[2,1]]},
  {next:0,delay:5,emit:true,matrix:[[1,4]]}
]});
const s=m.advance(m.initial(),4n);
console.log(s,m.select(s,1n),m.count(s,12n));
```

The first edge fires at tick 3. At tick 4 the state has controller 1, age 1, payload [1], one completed round and zero pulses. The next pulse lies four ticks ahead. Two pulses occur in the next twelve ticks, including the one on the deadline.

## Contract

Use plain records with the indicated fields and dense arrays. Each of the 1 to 256 rows specifies a zero-based successor `next`, an integer `delay` from 1 through 1,000,000,000, a Boolean `emit` and a matrix. For payload width w from 0 through 16 the matrix has w rows and w + 1 columns. Every coefficient and payload coordinate is an integer from 0 through 15. The compiler copies the row data. Width zero uses an empty payload and an empty matrix.

| Operation | Result |
| --- | --- |
| `initial()` | Fresh `{q,age,x,rounds,pulses}` with all fields and digits zero. |
| `validate(s)` | Returns s after checking its local domain. Invalid inputs throw. |
| `advance(s,dt)` | Fresh state after dt ticks, computed from paths and matrix powers. |
| `direct(s,dt)` | Fresh state after dt individual tick iterations, for small comparisons. |
| `count(s,dt)` | BigInt number of emitted pulses on relative ticks 1 through dt. |
| `select(s,k)` | Relative BigInt tick of future pulse k, or `null` when the future stream has fewer than k pulses. |

Use nonnegative BigInts for dt, rounds and pulses, and a positive BigInt for k. The controller q indexes a row. Age counts completed ticks in this row, from zero to one less than its delay. Pulses cannot exceed rounds. Validation admits arbitrary legal starting coordinates and counter offsets. Reachability from reset is a separate question.

Each tick increments age. When age reaches the delay, the row multiplies the column vector (x, 1) modulo sixteen, installs the resulting payload and successor, resets age to zero and increments rounds. A true emit flag also increments pulses on this tick. All outputs read the same old payload. Controller transitions and timing depend exclusively on q and age.

## Clock and pulse proofs

Each controller has one successor. Following successors first visits distinct vertices, then repeats a vertex. The repeated vertex becomes the cycle anchor. A path joining a previously traced component shares its anchor. The compiler stores a path to this anchor for each vertex, including other vertices on the cycle. At the anchor the path length is zero. Each path has fewer than N edges for N rows. One cycle has at most N edges. Each cycle stores its duration, number of rounds, ordered pulse offsets and number of pulses.

A query starts with budget age + dt measured from the beginning of the current row. Every pulse in that row occurs at its end, strictly after the starting age. When the budget covers the path to the anchor, subtract its duration and use Euclidean division by the cycle duration. Add the path totals and the quotient times the cycle totals. The remaining budget covers a strict prefix of one cycle. A budget ending before the anchor covers a strict prefix of the initial path.

For each vertex the compiler concatenates adjacent blocks to obtain blocks of 1, 2, 4 and successively doubled numbers of edges below N. It scans block sizes in descending order, accepting each block whose duration fits the residual budget. Positive delays make feasible prefix lengths an initial interval. Each accepted block therefore sets the corresponding bit of the maximum feasible prefix length. The residual time equals the final age. The durations of all stored blocks are bounded by 256,000,000,000, within the exact integer range of JavaScript numbers. Large times stay in BigInt until division or a path bound establishes this range.

Selection in the initial path uses the same descending search for the longest prefix with strictly fewer than k pulses. The following edge supplies pulse k. For later pulses subtract the path total from k and convert to a zero-based index. Division by the cycle pulse count yields a lap number and an index into the pulse offsets. Add the path duration and the complete lap durations, then subtract the starting age. A silent cycle terminates the stream after the path pulses. These rules give `count(s,t - 1n) === k - 1n` and `count(s,t) === k` for every finite result t.

## Bounded matrix powers

Append a final row (0, ..., 0, 1) to each matrix. Successive blocks A then B have product BA. Each path and block caches its product on first use. A lap begins and ends at the same anchor, so every entry into a cycle can use the same powers. This works for singular and noncommuting row maps. The byte accumulator wraps modulo 256. A final low-nibble mask gives the exact result since sixteen divides 256.

For dimension d = w + 1 let L be the least common multiple of the integers 2^i − 1 for i from 1 to d. Let m be the smallest power of two at least d. For an arbitrary lap matrix A, the following identity holds modulo sixteen.

$$
A^{8d}(A^{8mL}-I)=0.
$$

To prove it, first reduce A modulo two. Every irreducible polynomial of degree i over the binary field with nonzero constant has a nonzero root in the field of size 2^i. Its root raised to 2^i − 1 equals one, so the polynomial divides X^L − 1. In characteristic two, raising X^L − 1 to the power m gives X^(mL) − 1. This covers every nonzero irreducible factor of the characteristic polynomial with its full multiplicity. The factor X^d covers the root zero. Cayley-Hamilton gives divisibility of every entry of A^d(A^(mL) − I) by two.

Write B = A^h(A^p − I). Doubling h and p gives the new expression 2A^h B + B². If B has entries divisible by 2^j for j at least one, both terms have entries divisible by 2^(j+1). Three doublings prove the identity.

For t complete laps at or above 8d, the payload exponent can therefore be reduced to 8d + ((t − 8d) mod 8mL). Duration, pulse and round arithmetic always use the full quotient. The maximum reduced exponent needs 108 bits at d = 17. Each cycle can retain at most 108 squared powers including the base. Clock queries avoid matrix products entirely.

There are O(N log(N + 1)) stored block descriptions and O(N) path and cycle descriptions. Each clock query scans at most eight block sizes plus constant many BigInt operations. A state query can additionally build missing products in O(d³) work per product, then apply each selected product in O(d²). The cost of BigInt arithmetic depends on operand lengths. The direct evaluator performs one loop iteration per tick and uses the original rectangular coefficients.

## Foundry adapter

```js
const {build}=require("../foundry/web/language.js");
const {machine,fromFoundry,guest}=require("./web/machine.js");
const program=build({controls:[12,3],entry:249,body:[
  ["xor",12,3],["bias",12,1],["add",3,12],["below",12,7,["add",0,1]]
]});
const m=machine(fromFoundry(program));
const s=m.initial();
s.q=5+16*9;
s.x[0]=13;
const y=m.advance(s,10n**24n+41n);
console.log(y.rounds,guest(program,y));
```

`fromFoundry(program)` takes a [Foundry build result](../../foundry/sdk/Discovery.md) with a version 2 proof. It snapshots the input and invokes Discovery verification against the actual device and wire records. The checker binds ROM, watches, publication mask, controller order and entry guard. It rederives all rows over every free payload assignment, including first positive return costs and entry register and flag restoration. The adapter requires one device, zero wires, publication mask zero and a start state at the proved PC, register and flag values with all RAM zero. It obtains the successor, delay and matrix from each verified row. Every completed PC return emits one Mosaic pulse.

At age zero, set q to the first controller digit plus sixteen times the second, using zero for an absent second controller. Set x to the other RAM digits in ascending address order. This encodes every legal RAM assignment, including the example with RAM[12] = 5, RAM[3] = 9 and RAM[0] = 13. The registers and flags remain the proved guard. The reset check ensures `initial()` agrees with the supplied start.

The state at positive age retains the current traversal's entry data. `guest(program,state)` verifies the program again, checks the machine domain, reconstructs entry RAM and runs the Continuity scalar interpreter for exactly age instructions. The result is a single `{pc,regs,flags,ram}` record. The return bound limits replay to 255 instructions. Use the same program for lowering and reconstruction. Plain machine specs and states carry no ROM identifier. An edit to the returned machine spec creates a new machine whose relationship to the ROM requires separate verification.

The ROM equivalence holds during autonomous execution from a valid entry. A Mosaic payload edit at positive age changes the stored entry coordinates and thereby redefines the prefix. A controller jump resets age. To model a physical RAM write during a traversal, first materialize the full guest state and continue in a guest interpreter with the edit applied. The machine contract exposes return pulses and reconstructed endpoints. Instruction traces and arbitrary interior publications require separate observation handling.

## Checks

The fixed suite compares against individual ticks for widths zero through sixteen, all starts of long paths and cycles, silent tails and nonzero ages. It checks pulse boundaries and split queries at large BigInt horizons, independently squares full matrices for a 513-bit exponent and exercises delays of one billion. For one and two controllers the Dispatch dense interpreter checks all 272 return rows of two programs and selected partial traversals. Mutations cover ROM bytes, a matching corrupted binding, altered matrices and costs, observation records, guards, reset state and wires.
