# Compiling a transient bound

A native search can first witness a return far into an already repeating trajectory. The origin of the reusable rule determines how many ticks the next query must still execute. [Helix](../web/anchor.js) compiles the [Strata transient argument](../../strata/review/Anchors.md) into a checked replay origin for arbitrary supported machine networks.

## Interface

Run this example from the Helix directory with Strata's native engine built.

~~~js
const S=require("../strata/web/strata.js");
const {anchor,verifyAnchor}=require("./web/anchor.js");
const node={kind:"machine",width:1,rows:[{delay:1,next:0,emit:true,matrix:[[1,1]]}]};
const p=S.compile({nodes:[node],wires:[]});
const s=p.initial(),law=anchor(p,s,1000n);
const checked=verifyAnchor(p,s,law.proof());
console.log(checked.info(),checked.advance(s,1n<<200n));
~~~

The opt-in constructor takes a frozen Strata plan, an entry snapshot and a discovery interval from zero through one billion ticks. Successful construction requires a native witness. A horizon shorter than the witnessed return cannot establish that witness. A trial finishing on a return can establish it with zero skipped copies.

The separate probeAnchor function accepts the same arguments. Its answer field holds the ordinary orbit result. Calling its build method performs the proof work from the captured witness, including independent control discovery and a fresh dynamic equality test. The deferred builder privately captures the relevant input and metadata when a witness exists. Edits to the returned result and subsequent edits to the caller's entry cannot change that evidence. The probe forwards native execution errors. The direct constructor translates exhaustion of the native event budget into an anchor budget refusal.

Construction refuses cells, nonlinear wire commands, intervals above the native limit and absent witnesses. Unexpected control, charge or return discrepancies are errors. The original Strata routes remain available. The native search checks up to 65,535 occupied boundaries, with a five million boundary limit for a native invocation.

A returned runner exposes these operations.

| Method | Contract |
| --- | --- |
| info() | Width in digits of the widest machine, control and native return data, measured probe and build nanoseconds |
| proof() | Detached structured clone with program, dynamic entry, discovery interval and deterministic measurements |
| eligible(s,t) | Reuse test for a valid snapshot and an unobserved duration |
| advance(s,t,watch) | Apply the checked rule or dispatch the request through the original plan |

The proof carries BigInts. verifyAnchor recomputes discovery and validation from the supplied plan, snapshot and the interval in the claim. It compares all deterministic fields with the detached evidence. Different absolute dates, additive counters and pulse totals with identical required residues can share the law. Every control row, age and payload digit must agree. An edited payload invalidates this specialization. An explicit watch, a guard miss or a duration below one full period beyond the anchor takes the ordinary Strata path. A reuse returns work.route equal to anchor. The result includes every original counter and wire total.

## Control discovery and checks

Write H for originalLead and L for period. The native probe has witnessed equal dynamic states at H and H+L. Both times are relative to the incoming snapshot. The dynamic coordinates comprise control rows, ages, all outgoing selector residues and payloads. An incoming pulse increments each outgoing selector modulo its own divisor. Only a new zero residue fires the command, after including the declared phase.

The separate control scan starts with the declared row delays minus ages, rows and shifted residues. At the least positive due offset it completes all tied rows and samples their emissions before visiting commands in declaration order. Only a jump changes the receiving control. Every selected jump resets age to zero and installs the row's new timer. Jumps targeting a common receiver follow the same declaration order as other commands.

These rules imply the same schedule as the original network by induction on occupied ticks. A repeated control signature determines all future row completions, emissions and ordered deliveries relative to that signature. The scan compares remaining delays, row identities and every residue. It saves checkpoints at the start and after occupied boundaries numbered 1, 3, 7 and so on. This is the native checkpoint sequence. A full dynamic match implies a control match, so the scan must find a return by the native match boundary. A discrepancy triggers an error. The scan stores two control images. Its worst-case work per occupied tick is linear in nodes plus wires. Every next due time through this search fits a signed 32-bit integer because the horizon and maximum delay are each at most one billion. A selector's shifted residue before reduction is at most two billion.

The controller's discovered lead B and period P receive another check. The original native program runs from entry to B and then an additional P ticks with recurrence disabled. The two endpoints must agree on all controller fields, and the total number of occupied boundaries must match the scan. Neither period must be minimal.

## Why the anchor is valid

Fix the verified controller cycle. On each lap the same row matrices and constant actions apply in the same order. Row maps are affine over the ring of integers modulo sixteen. Addition, assignment and identity preserve affinity. For an XOR command with operand b, the only possible affine constant is b and the multiplier must be the difference of its values at one and zero. Construction evaluates all sixteen inputs against those coefficients. A single mismatch declines the graph. This requirement is conservative even for unreachable commands.

The lap map is a product of affine maps because every row reads its own machine's payload and every wire command carries a constant. Let one factor have w digits. Its image after j laps is a translate of the image subgroup of the j-th power of the linear part. These images are nested. Each distinct shrink reduces cardinality by at least a factor of two because the initial finite group has order 2 raised to 4w and every subgroup has power-of-two order. Adjacent equal images stay equal under further application. By 4w laps, the map permutes a stable finite image. With m the maximum width, all factors occupy their stable images by

$$A = B + 4mP.$$

The product is a permutation there. Some positive number of complete laps therefore returns the dynamic state at A to itself. Let Q denote such a tick period. For A earlier than H, choose k with A+kQ at or beyond H. The witnessed equality at H and H+L propagates to A+kQ and A+kQ+L. Subtracting k copies of the period Q from both positions proves equality at A and A+L. Thus the same L works from J = min(H,A). This proof needs no divisibility relation between the two discovered periods. The width-zero case has a singleton payload and A equals B.

The bound is sharp. For a single w-digit payload, shift left one position and place twice the previous first digit into the last slot. Every w laps double the entire payload. Starting with one in the last slot gives an eight in the first slot at lap 4w−1 and permanent zero from 4w. A recurring dynamic state at an earlier lap would contradict that last change. The implementation tests every width from one to sixteen.

## Execution and accounting

The [Strata return checker](../../strata/web/return.js) executes the original program to J and from J to J+L with skipping disabled. It requires equal complete dynamic coordinates and computes the additive increments from those endpoints. The full witness and the new check are both within the discovery duration. The payload, row and residue guard binds this rule to future requests. The observation at duration T at or beyond J+L uses

$$n=\lfloor(T-J)/L\rfloor,\qquad U=T-nL.$$

The ordinary native calendar executes U ticks from the caller's snapshot, and the rule adds n copies of each checked counter increment and nL ticks of elapsed time. The same residual dynamical state occurs at T by the proved recurrence. The initial counter origin is preserved. Time and counters follow the parent BigInt contract. A watch requires the first matching mark and therefore always delegates.

Moving J earlier can only increase or preserve n. Consequently U and the number of occupied boundaries in that prefix can only decrease or stay equal. This gives a residual work bound. It supplies no guaranteed wall-time speedup. Search, extra native checks, copying, guard evaluation and proof construction consume real time. probeNs measures the discovery call. buildNs includes probe and capture time and the subsequent compile and validation interval, excluding any waiting between deferred probe and build. They are nested measurements. Detached proof export and independent import have their own costs. The work.cuts field of a reused result counts physical boundaries for that answer. Discovery and validation are separate construction work.

## Executable checks

Run `node tests/anchor.js`. The [suite](../tests/anchor.js) follows all 256 one-digit affine maps from all 16 starting values with an independent finite trajectory oracle. It checks very large queries and first usable boundaries. Additional controls exercise the sharp family, zero width, the longest row delay, high row indices, simultaneous commands spanning multiple native delivery words, altered entry data, shifted counters, all XOR constants, refusal paths, watch fallback and deliberate certificate changes. The constructor and detached checker share code. The independent orbit enumeration and direct execution comparisons test the named families.
