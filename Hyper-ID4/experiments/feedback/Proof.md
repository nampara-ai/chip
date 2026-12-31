# Exact feedback from digitally observed instructions

[Implementation](web/feedback.js) · [Cascade model](../cascade/Proof.md) · [Independent distance argument](span/Protocol.md) · [Period controls](lab/Protocol.md)

## Contract

Fix the ROM, device, synchronous observation predicates and delivery wires. One clock executes one instruction, samples the resulting state, then commits all transfers. Public observation ends execution after delivery. The answer comprises the full PC, four registers, four flags, sixteen RAM nibbles, firing count for each wire, elapsed clocks and simultaneous public bits. The processor boundary here is digital. A new host edit or input requires a new query from the edited state.

Use Cascade's first positive return to the entry PC residue as a round. A PC-sensitive watch or payload forces modulus 256. Otherwise take the least power of two that repeats the padded image. Displacements of identical control paths are translation invariant modulo 256. Thus rows can be shared across PC aliases while preserving the full PC. Both new methods require at most 256 clocks on every possible route through a round. The chain is finite because each further stage adds a new RAM owner. Bottom-up maximum and minimum costs are conservative across all row combinations.

### Local trace lemma

Each segment starts at a fixed residue with R1 through R3 fixed, R0 and four flags unknown, a set of known digits, and arbitrary other RAM. Track exact values and defined bits instruction by instruction. Every unknown operand or control bit needed for a computation forces refusal. Movements and constants update their defined targets. Logic and loads define zero and sign, shifts also define carry, and arithmetic defines all flags. A remaining unknown flag bit still equals its original value. Require restoration of the three parameters and a defined R0 at every accepted exit.

Every load, store, live RAM test and nonconstant RAM payload must access a known digit. A mismatched known predicate excludes an event. A live match must be decidable. Count a firing wire once even when multiple trigger bits match. Sample all payloads before any writes. For each target take the last assignment or post-instruction value, then apply combined XOR and addition modulo sixteen. A constant zero XOR or addition has no state dependency. These rules prove by induction that the exit, exact cost, PC displacement, active RAM values, transfer counts, presence of publication and scratch transformation are independent of unspecified inputs. A flag transformation is a constant or identity on each bit.

Discovery stops at the first return or a new stage load. Earlier writes may be ordinary stores or active deliveries. Only the supplied instructions and descriptors determine the tables. The compiler examines every local input, including unreachable values. A conservative rejection is permitted.

## Method one. Joint finite maps

Coalesce RAM owners when a local trace needs another digit. If a later trace depends on an earlier group, merge the contiguous groups through the current one and restart at that earlier entry. Temporarily different parameters on a candidate cut or multiple continuation addresses may also require a larger group. Discard the old rows on every such merge. Each expansion increases the proposed domain or combines groups. An accepted partition has distinct owners, at most three nibbles per group, one continuation residue per cut, and no remaining external dependency except the event that invokes the next group. A wire table limit also applies. Discovery makes no completeness claim.

For group i with dᵢ digits there are Nᵢ = 16^dᵢ inputs. The trace lemma yields the local state transition fᵢ, the continuation hᵢ in {0,1}, and local cost cᵢ. Feedback inside the group is unrestricted subject to the lemma. The sequence of inputs has a tail μᵢ and a cycle λᵢ with μᵢ + λᵢ ≤ Nᵢ. For m visits denote the sums of hᵢ and cᵢ by Hᵢ(m) and Cᵢ(m). A quotient and remainder after the tail evaluate each sum exactly. Write v₀ = n and vᵢ₊₁ = Hᵢ(vᵢ). Then

    T(n) = Σᵢ Cᵢ(vᵢ).

Each successor visit corresponds to one earlier continuation in order, so induction proves this identity and the same sum for PC displacement and every transfer. The terminal row on the final path determines R0. For each preserved flag bit, find the last writing visit within each group by looking at the partial cycle, one previous cycle and the tail. Convert a successor visit to its parent visit using the position of the corresponding continuation. A descendant wins ties. The earliest public visit follows the same ordered conversion, taking minima. A missing event has infinite position. Cap the quiet result strictly before that round and execute the necessary instructions on the dense machine. This is the [Cascade proof](../cascade/Proof.md) on the product alphabet.

### Uniform clock inversion bound

Set D to the product of cycle lengths and set the successor rate beyond the chain to zero. Define the rational rate rᵢ by averaging cᵢ + hᵢ rᵢ₊₁ over the local cycle. By backward induction D rᵢ is integral. The residual

    Eᵢ(m) = Cᵢ(m) + Hᵢ(m) rᵢ₊₁ − m rᵢ

is periodic after μᵢ. Its first μᵢ + λᵢ values starting at zero contain both extrema. The internal charges cancel at the actual visit counts, giving T(n) − n r₀ = Σ Eᵢ(vᵢ). Let L and U be sums of the scaled minima and maxima. Any deadline t has its greatest affordable count in

    [ max(0, floor((Dt − U)/(Dr₀))), floor((Dt − L)/(Dr₀)) ].

The lower end fits, by the upper cost bound or T(0) = 0. The upper end follows from the lower cost bound. Costs are positive. Clipping both ends at the last quiet count preserves feasibility. The local effective charges and their means lie between one and the structural maximum suffix cost, at most 256. A residual step has absolute size at most 255. Its range is at most (Nᵢ − 1) × 255.

With sixteen digits the largest sum of Nᵢ − 1 is 5 × 4095 + 15 = 20,490. Joining smaller groups increases the sum. Two pairs give less than a triple and a singleton. Thus the search has at most 5,224,951 candidates, since r₀ ≥ 1. Upper-midpoint bisection takes at most **23 cumulative cost evaluations** for any deadline. Integer bit length, table construction and last-writer work remain separate.

### Least period

Given a lower RAM period P emitting E visits per repetition, an additional group of steady period λ requires λ/gcd(λ,E) lower periods. Zero visits freeze its state. If necessary, advance a whole number of lower periods to pass the group's transient before applying this argument. This induction gives the least RAM period, as in Cascade. The full PC and scratch correction below applies to both methods.

## Method two. Synchronized handoffs and return words

A long feedback edge may couple every digit. This method examines sixteen inputs per stage. At entry to stage i require a proved vector of all earlier digit values. Trace each possible current digit with this vector. Permit reads by predicates and payloads and writes to the current and earlier digits. A distinct new load defines a proposed next stage. Every continuing exit must agree on its destination residue and the entire resulting earlier vector including the current digit. This is the synchronization condition. Later digits are untouched. By induction the entry vector holds on **every** invocation even after deep feedback. A terminal exit can leave different earlier digits for every local input. Multiple continuing inputs are allowed.

Call one traced segment an atom. A continuing atom consumes zero complete returns and a terminating atom consumes one. Both have positive instruction cost. For each stage and each u, build a word Wᵢ(u) starting at that stage's entry and ending immediately upon entry to its successor, or an infinite path if the successor is never reached. Words refer to previously built words. We use concatenation and one eventually repeating suffix.

### Induction on depth

For a continuing row, the atom alone suffices. For a terminating row write y for its output RAM. Its atom ends at the root. To reach stage i again, append

    W₀(y₀) W₁(y₁) … Wᵢ₋₁(yᵢ₋₁).

For i = 0 this suffix is empty. Earlier words cannot touch later digits. Each finished word supplies the next proved handoff vector and leaves that next digit equal to its indicated y. This proves the concatenation, including overlapping backward updates from the original terminating atom. An infinite subword absorbs everything following it. On finite completion, the next visit to i starts at yᵢ. Follow this local functional graph until a continuation, an absorbing subword, or the first repeated digit. There are at most sixteen distinct inputs. At repetition the intervening words form a cycle. PC translation and scratch patches handle their remaining variation. This constructs all sixteen Wᵢ entries by induction.

To start from RAM x concatenate W₀(x₀), W₁(x₁) and so on until the first infinite path. The final stage always terminates. A finite prefix H and a nonempty repeating word B therefore exist. A feedback write can permanently silence higher stages, including after a long transient. The construction retains the first such absorbing cycle at its actual depth.

### Exact slicing and stopping

Each finite node stores clocks, completed returns, the length following its last return, displacement modulo 256, digit assignments, scratch patch, count vector and first public round within the word. Concatenation adds clocks, returns, counts and displacement. Later writes take priority, untouched fields preserve previous values. Trailing clocks reset when the right word contains a return and add otherwise. If the left side is quiet, offset the first visible right round by the left return count. These rules describe literal concatenation and are associative. The output vector of an atom can include unchanged earlier digits because their exact inputs were proved. The summary is used only at a reachable entry to that node.

For a positive target skip whole quiet nodes strictly below the remaining budget. Equality is safe for clock targets and for round targets ending exactly at a return. A node with trailing clocks after its last completed round must be opened on round equality. A node containing any public observation must also be opened if approached. For an uninterrupted repeating word of weight w in the selected unit, take floor((remaining − 1)/w) copies. Both cycle weights are positive. Multiplication accounts for additive quantities. Applying the last assignment once suffices for digits, registers and each flag bit since identity and constant patches are idempotent. Descend into the unique remaining copy. A partial or public atom is settled by the dense engine through its exact stopping instruction. A zero request leaves everything unchanged. Work records separate summary clocks from physically stepped suffix instructions.

This procedure uses **zero cumulative cost probes**. It spends work on a bounded traversal of the stored concatenations. Let atoms have height zero. A termination at depth i appends at most i earlier waits, then the new wait concatenates at most sixteen segments. By induction the maximum height through depth i is at most 2(i + 1), including an absorbing prefix. The initial concatenation adds at most one level. Maximum fanout is sixteen. A visit opens at most one child recursively at each level. It inspects at most sixteen child summaries per level. The head and cycle together require at most 2 + 16 × 33 = **530 node inspections** because the cycle is reached only if the head was taken whole. At most one scalar atom of at most 256 clocks remains. The bound excludes construction, integer bit cost, vector width, separate proof calls and host interaction.

### Exact residual extrema and minimal periods

Let P and T be the cycle's return and clock totals. The scaled deviation P × clocks − T × rounds adds under concatenation and vanishes over B. Its extrema **at complete return boundaries** occur at zero or after some terminating atom in H or HB. A bottom-up traversal shifts each child's extrema by the deviation before it. Memoization visits each reachable node once. This yields exact extrema for the formal uninterrupted path, even in the presence of a public stop.

Take the surviving cycle owner j. It visits λ distinct local states in a complete cycle. Earlier words cannot alter digit j. No higher stage executes on this cycle. There are exactly λ visits to j every P returns. The state of RAM at each root boundary repeats after P returns once the cycle is established. Any eventual RAM period Q must reproduce the visitation pattern because control on every cut is determined by RAM and fixed parameters. It contains a positive number m of visits to j. Returning its digit requires λ to divide m. The visit density also gives m/Q = λ/P, hence P divides Q. This proves minimality including a stall at an earlier depth.

For both methods take the PC displacement Δ over a steady RAM period P. Its least restoration factor is 256/gcd(256,Δ). Repeated RAM paths give identical scratch patches. One additional RAM period puts scratch on its eventual trajectory by idempotence. For renewal, a safe full-state steady upper bound is H.rounds + 1 + P, allowing a cycle that starts inside a round. For groups use the established RAM boundary plus P. Given the full period Q, equality at n and n + Q implies equality at every later pair by determinism. Binary search gives the earliest full-state prefix. This proof call uses a separate search. For publishing executions only the first public round is reported.

## Scope

The statements are sufficient conditions on a finite digital ISA and its observation model. They rely on exact integer arithmetic. The implementation validates the preconditions conservatively. The proof concerns the algorithms, and independent tests exercise their implementation. A non-synchronizing four-digit dependency, unknown live scratch, altered parameters or a richer feedback topology may require fallback. Retain frozen Cascade for previous domains and ordinary fallback. Arbitrary-precision calls require a certificate.
