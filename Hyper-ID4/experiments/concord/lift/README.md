# Lift

Lift is a separately frozen extension of [Concord](../README.md). It was developed after the [first independent trial](../evidence/transfer.json) and retains the original implementation and its eight refusals. Use `require("./lift/compile.js").compile(spec)` from the Concord directory. The explicit feedback interface, guards and observation contract are the same. The entry point tries a new machine-only law with the requested grant. On refusal it delegates to Concord with a separate grant. Its automatic session retains one Lift law for durations above one billion ticks and delegates shorter durations and refusals. Cell systems and explicit compile options use the original path. Check the law type as well as the route. Reconstruction uses shared code.

## Uniform cancellation by successive powers of two

[Finite](finite.js) works on any finite word of receiver rows, additions, XORs and assignments. That word can include branches in the separately compiled control clock. The control proof must first establish a prefix and a repeating schedule independent of the payload. A word acts on w digits modulo sixteen. Write T for its complete lap and M for the chronological product of linear parts over the two-element field. Addition and XOR contribute the identity. Assignment clears one coordinate. The matrix depends on the word and covers every payload.

**Lemma.** For k from zero through three and arbitrary integer vector z,

$$
 T(x+2^k z)-T(x)\equiv 2^k Mz \pmod {2^{k+1}}.
$$

It suffices to verify each primitive and compose. A row's bias cancels. The displayed difference of additions is unchanged. Inputs to XOR agree in the k lower positions. The difference at position k records whether that bit disagrees. XOR with the same constant preserves this disagreement. Assignment removes it. Reduction modulo sixteen preserves each congruence. These arguments also show that every primitive preserves equality modulo each power of two.

**Theorem.** Given $M^{a+r}=M^a$ for $a\ge0,r>0$, every trajectory has a preperiod at most $4a$ and a period dividing $16r$.

Let $x_n=T^n x$. Induct on k from zero through four. Claim $x_{n+p}=x_n$ modulo $2^k$ whenever $n\ge ka$, with $p=2^k r$. The base is equality modulo one. On that tail define

$$
 y_n=(x_{n+p}-x_n)/2^k \pmod 2.
$$

By the lemma $y_{n+1}=M y_n$. For $n\ge(k+1)a$, $y_{n+r}=y_n$. As p is a multiple of r, $y_{n+p}=y_n$. Therefore

$$
 x_{n+2p}-x_n\equiv 2^k (y_{n+p}+y_n)=0 \pmod{2^{k+1}}.
$$

This completes the induction. The cancellation holds even when the complete trajectory has never been visited. For b-bit digits the same argument gives $ba$ and $2^b r$.

The compiler compares full binary matrix powers starting with the identity. A repeat proves the premise by multiplication. Stabilization of the image takes at most w strict dimension drops, then M acts invertibly on its image. The implementation refuses periods above 256 and uses explicit limits for storage, work and tape size. A larger period can still be mathematically valid. The bound is sharp. The [fixed example](test-finite.js) doubles one digit and rotates a triple while adding one to one of its members. Its binary index is one and order three. Starting at one, the first digit vanishes after four steps. Three rotations add one to all three digits. Starting with zeros, a partial rotation after whole triples produces unequal digits. The triple has exact period 48.

For a query process the actual prefix, reduce complete lap count by this theorem and apply the exact remaining events including ties. A zero reduced count still includes the required prefix. Counts and ages come from the unreduced clock. Binary products use row masks of at most sixteen bits. The evaluator packs four output residues in separate bytes. Each lane adds at most 225 to a value at most fifteen before masking, so no carry crosses the byte boundary. The work grant includes a conservative bound on the number of packed lap operations per lookup, including the last fractional lap. Grants use compiler accounting units.

## Phase-dependent transport

[Phases](phases.js) handles large alignment periods for autonomous single-row sources and receivers. It retains the [original signed cover](../sdk/Signal.md). The following coordinate choice happens **inside** each already verified term. External independence still uses the original increment proof. The common-grid construction derives its phase count and action lists from the actual selectors. In each phase, tabulate each digit's entire ordered unary map f. Among slopes s modulo sixteen choose the smallest period m of the residual

$$
 f(x)-s x.
$$

Search the five divisors of sixteen in order, trying each slope, and check the identity for every digit input. The chosen period is sufficient because multiples of m preserve this residual by repeated addition. This also proves optimality within these scalar slope choices. For example, XOR by five has increment period eight with slope one. With slope minus one its residual is five plus twice the bit of weight two, interpreted with that weight. This has period four. Three independent readings at that precision use 64 keys in place of 512. Other slopes and composed actions are handled by the same enumeration.

Close the dual observation under every selected diagonal slope matrix and the receiver linear part. Include each digit's required residual reading in every phase in the seed set. For any subword and entering phase j a table gives

$$
 x'=A_jx+b_j(K(x)),\quad K(x')=g_j(K(x)),\quad j'=j+h\pmod p.
$$

Here h counts horizontal grid actions and p is the selector phase period. At a leaf the residual is determined by the key. Closure transports its kernel through the corresponding linear part. This proves the table on the entire fiber from its representative. If a second word follows, use its matrix and bias at phase j plus h, applying the affine composition formula in the original proof. This permits different linear parts at different phases. The chronological Euclidean recurrence stays valid.

Store the binary concatenations as a shared directed acyclic graph with exact horizontal lengths. A full lap resets both phase and row spacing. Its phase-zero action has a common linear part on every key, so the original key repetition proof applies. To find the prefix immediately before horizontal k, descend left if k is smaller than the left horizontal length. Otherwise execute the full left summary, subtract its length, update phase and descend right. Even a zero-length vertical subtree must execute when it precedes the requested action. Induction on the concatenation proves the endpoint. Apply that last action and the remaining receiver rows. Storage scales with the node count times $p(w^2+N(w+1))$ for N keys. The lookup descends one path after whole laps.

## Test and publication contract

The [original independent exercise](../transfer/Protocol.md) becomes a repair test. Record every old and new outcome. Freeze this directory and its parent manifests on GitHub, read back file identifiers, then draw a new OS key of 128 bits. Run three [timing processes](Timing.md) using the new draw before other computations. Measure admission, exact queries and total first cost on all 24 programs. Then run the original compiler and the extension on the same 24 fresh graphs with the unchanged independent driver. Compare input and reference digests per graph, including refusals. Apply the existing Signal and Grid drivers on their original and new keys, changing the candidate import to Lift. Their JSON retains the candidate field name Concord. These are additional parameter draws from previously observed families.

The [fault runner](faults.py) verifies clean controls on each side of ten deliberate errors. [Finite tests](test-finite.js) cover sharpness, scalar exhaustive checks, ordering, controls and refusal. [Phase tests](test-phases.js) exhaust every ordered pair of digit commands, check affine residuals on every congruent pair, compare exact results against native and the independent finite route, split large requests and reject corrupted descriptions. No score depends on a timing threshold. Run `make -f Release.mk lift-check` after publication to review the recorded results.
