# Foundry source and ROM discovery

## Contract

The checked fragment executes one ID4 device with no wires. An entry fixes the full PC, four packed registers and four flags. Each of the sixteen RAM digits ranges independently over zero through fifteen. One or two distinct RAM addresses supply a controller. All remaining addresses, in ascending order, form a payload. With two controllers, row number `q` equals the low digit at `controls[0]` plus sixteen times the high digit at `controls[1]`. The controller order in source is significant. Discovery sorts addresses and derives its own row numbering.

Each row describes the first positive return to the entry PC, within 256 instructions. The register word and flags at return must equal the entry guard. The proof includes a next controller, cost in guest clocks, a payload matrix, explicit load-before-store and store masks, and a first publication offset with every simultaneous public hit bit. Zero offset means no publication. The matrix has one column per payload digit and a final constant column. For two controls its shape is 14 by 15. Each row is evaluated modulo sixteen.

The hypothetical full return includes the suffix after a hit. A live query stops on the hit tick. The checker proves the suffix to establish closure for the entire transition. A published interior state requires an actual prefix of ID4 execution. Publication masks include at most 64 bits and use decimal strings inside proof objects. Device publication selectors are BigInts. The masks named `read` and `write` describe explicit RAM instructions over the hypothetical return. Observation dependencies, the entry guard and input controller belong to the separate law contract. Scheduling an edit across a return requires accounting for all of them.

## Source

From this experiment's directory after building the native module, run the following with Node.

```js
const F=require("./web/foundry.js");
const source={
  controls:[12,3],
  entry:249,
  body:[
    ["xor",12,3],
    ["bias",12,1],
    ["add",3,12],
    ["below",12,7,["add",0,1]],
    ["unless",3,9,["sub",1,0]],
    ["shl",4],
    ["not",6]
  ]
};
const observation={
  watches:[{op:[255,195],ram:[[3,15,11]]}],
  publish:1n
};
const {devices,wires,start,proof}=F.build(source,observation);
start[0].ram[12]=5;
const direct=F.compile(devices,wires,proof);
const discovered=F.infer(devices,wires,start);
const budget=1000000000000n;
const answer=direct.runBig(start,budget);
require("node:assert/strict").deepEqual(discovered.runBig(start,budget).states,answer.states);
```

The source body is a sequence of actions with immediate visibility of each update. `entry` defaults to zero. A built process starts at that PC, registers 17, flags zero and cleared RAM. Source decisions see the current digit, including writes by earlier actions in the same return.

| Form | Effect |
| --- | --- |
| `["set",i,k]`, `["bias",i,k]` | Assign immediate k or add it modulo sixteen. |
| `["copy",i,j]`, `["add",i,j]`, `["sub",i,j]` | Copy digit j to i, add j to i, or subtract j from i. A controller destination requires a controller source. |
| `["not",i]`, `["shl",i]` | Complement four bits or double modulo sixteen. |
| `["and",i,j]`, `["or",i,j]`, `["xor",i,j]`, `["shr",i]` | Controller logic. Right shift inserts zero. |
| `["below",i,k,action]`, `["unless",i,k,action]` | Execute one primitive action if controller i is less than k or differs from k, respectively. |
| `["wait",n]` | Emit n no-op bytes, outside guards. Layout jumps also consume guest clocks. |

All i, j and k in this table are digits from zero through fifteen. The input accepts up to 128 top-level actions, each wait up to 128, and 256 emitted bytes total including control flow and scratch restoration. The assembler places six instruction slots per eight-byte group, with a forward jump over a reverse jump for the return path. It aligns conditional actions within branch range. The final arithmetic sequence restores the entry scratch values. ROM addresses wrap modulo 256. The emitter derives path costs and publication candidates by scalar execution over the actual layout. It computes a separate source-level payload map from the zero vector and the coordinate vectors, then submits the whole candidate to the checker.

A watch may constrain `op` on the executed byte, `pc`, `regs` or `flags` on the post-instruction state, or any list of post-instruction `ram` tests. A scalar field uses `[mask,value]`. Each RAM test uses `[digit,mask,value]`. The comparisons select equality on masked bits. The checker accepts a maximum of 256 RAM tests across all watches. A proof needs a first hit uniform over the payload for each controller assignment.

## Proof argument

Write $R=\mathbb Z/16\mathbb Z$. Fix an entry controller assignment. Initially every digit is either a known constant or a coordinate of a free input vector x. Track affine forms

$$
v=c+\sum_i a_i x_i \pmod {16}.
$$

The checker uses coefficients indexed by the original sixteen addresses. Choosing a controller replaces that input's coordinate with a constant, so its coefficient stays zero. This makes the support of each expression available as a RAM mask.

For MOV, immediates, loads and stores, the corresponding assignment preserves the affine invariant. ADD and SUB operate coefficient by coefficient. Complement equals 15 minus the operand and a left shift equals doubling. Constant logic and right shifts use the concrete ISA. Equal operands and the literal masks zero and fifteen admit elementary simplifications. XOR with eight toggles the high bit exactly as addition of eight modulo sixteen. Other unresolved nonlinear operands trigger a dependency request.

Let g be the greatest common divisor of sixteen and all coefficients of v. The image of the linear part is precisely the ideal of multiples of g in R. Divisibility gives containment. A coefficient with smallest power of two dividing it generates that ideal, since its odd factor is invertible modulo the reduced power of two. When all coefficients vanish, g is sixteen. Thus the low bits selected by g minus one are fixed. Every higher bit can vary. In the implementation, OR all coefficients into b. Then `(b | -b) & 15` selects exactly the bits at and above the lowest set bit, with zero for a constant. A known mismatch on fixed bits rules out an entire masked test. A surviving comparison touching a varying bit requires refinement. This rule preserves exactness even when different comparisons share variables.

The checker tracks zero, carry, negative and overflow separately. An affine value with a fixed nonzero low bit has zero flag clear. A constant has definite zero and sign. Shifts take carry from the specified old bit. Definite ADD and SUB use unsigned carry or no-borrow and signed range overflow. Subtracting a value from itself gives zero with carry and clear overflow. Other data-dependent arithmetic flags carry conservative dependency sets. All unaffected flags retain their prior values.

Induct on guest instructions. Exact affine expressions and every definite flag agree with the scalar machine on all free payload assignments at entry. A used conditional branch needs a definite flag whenever the target can differ from fallthrough. A watch can be ruled out by any definite mismatch. For every surviving published watch the comparisons must be definite through the first hit tick, which establishes all simultaneous bits. These rules imply a common PC path, first publication and explicit memory masks. The first exact PC return determines a unique positive cost. Closure additionally requires all scratch values to match the guard and every next controller digit to be independent of the payload. Restricting the final affine rows to payload columns yields the certified matrix.

The source equations give affine maps for each controller assignment by induction on the source actions. Every branch reads controllers, and only controllers supply variable inputs to nonlinear instructions or controller writes. For an affine map F, its constant is F(0) and column j equals F(e_j) minus F(0), valid over this ring. The checker independently rederives the ROM equations, timing and observations, then compares all fields including the board binding. Evaluating a few point values alone could miss nonlinear terms. The universal claim here follows from the instruction induction and the row comparison.

## Raw ROM discovery and limits

`discover(devices,wires,states)` takes its guard from the supplied state and ignores the particular valid RAM values when proving rows. It first tries a symbolic return with all digits free. A necessary unresolved operation, decision, public observation or next-controller value requests the support of its inputs. The search adds the requested coordinates, then restarts across every assignment of the expanded controller. Each successful expansion adds at least one address. The controller limit is two. With a completely affine, unguarded return, discovery computes the dependency closure of each possible controller digit from the resulting matrix. It selects a closed singleton or pair when available.

At most one row with no controls, sixteen one-control rows and 256 two-control rows are explored along an expanding search. Each row uses at most 256 instructions. The search is conservative. For example, joint predicates can be contradictory despite each individual comparison being unresolved. An unnecessary dependency can push the requested dimension past the limit. Shortened PC phases, missing closure, unproved predicates and budget violations may return `null`. The ordinary engine remains available. Malformed inputs can raise validation errors. Explicit verification rejects a faulty claim.

The raw and source paths share the symbolic checker. Their agreement tests discovery and lowering. The separate Dispatch dense interpreter supplies the comparison oracle for concrete states. The proof relies on the correctness of the checker, the ISA semantics and the runtime implementation. It has no proof-assistant certification.

## Tests

Run `node tests/discovery.js` from this directory with the native module built. The fixed suite exhausts all 256 operand pairs for each of eight arithmetic or logic opcodes. Sixty-four simultaneous watch channels encode the result, flags, operand and RAM evidence. Further cases exercise a 256-clock wraparound, a single controller, feedback that requires a second digit and masked observations of a nonconstant affine value. Faults include corrupted law fields, a changed instruction with its binding also updated, a third independent input, a payload-dependent publication and invalid source programs.

The exported `campaign(seed,n)` draws n source programs and n separately assembled bounded-loop ROMs. A raw loop repeatedly decrements digit a and applies a logic operation to b between decrements. For initial a let m equal a when positive and sixteen otherwise. The exit leaves a at zero after m decrements and applies the b update exactly m minus one times. The entry load and exit path cost six clocks together. Each earlier iteration adds nine clocks. The independent loop oracle checks this formula. The sampling code lives in `lab/discovery.js`.

For every two-controller row, the campaign exercises a new payload, the complete hypothetical return through a PC watch, the first actual published mask and time, and the native one-return query. It also traces explicit RAM masks for one selected row per program and compares five native clock deadlines against the dense interpreter. The reference clock total includes the masked trace and deadline comparisons. A held-out seed selects new instances of these documented families. Coverage of arbitrary ROM distributions remains unmeasured.
