# Transfer challenge

## Registration and replay

Freeze the compiler before designing this panel. The design used the Residue and Spectrum readmes, the Mosaic machine contract and the Lattice policy, followed by public API calls with the development key. Freeze this document and [the generator and checker](check.js) before drawing one independent 128-bit key. Retain the key and every trial. Reuse the installed native worker. Run from the Residue directory with Node 24.

~~~sh
node transfer/check.js development
node transfer/check.js "$KEY"
~~~

The evaluation key consists of 32 lowercase hexadecimal digits. For trial i the random stream concatenates SHA-256 blocks of the UTF-8 string `transfer/1/KEY/i/j`, with the key substituted literally and both indices in unpadded decimal, beginning at zero. Draws take successive unsigned big-endian 32-bit words modulo the given range. Each trial has a separate stream. Development runs serve as diagnostics. This experiment measures correctness and coverage on two constructed families. All claims concern complete states and first hits.

## Clocks and collisions

Trials 0 through 11 use finite memory. Trials 12 through 17 carry a persistent linear form. Even trials use four machines and odd trials use five. Every machine has three to five payload digits, a randomly labelled cycle of four to six rows, unequal delays and a mix of emitting and silent rows. Each cycle ends in an emission. Its duration P and source selector stride D are distinct primes. All primes in one instance differ. Each source drives one wire to every destination including itself. The wire list mixes ADD and XOR in shuffled order. Each destination receives both operations on a common digit.

Choose H from 10000 through 15999. At relative time zero each machine is at offset −H modulo P from its cycle origin. Choose a positive pulse counter so its total at H is divisible by D. Each source then delivers to every receiver at H. Counters include large offsets. The joint control and selector period is

$$
L=\prod_i P_iD_i.
$$

Indeed a return to the entering row and age requires whole laps. Each lap emits a positive number of pulses smaller than D, so a residue return requires a multiple of D laps. The factors are pairwise coprime. Each receiver sees every source.

For trial i set \(T=H+L(2^{317+37i}+u)\) with \(0\le u<100000\). The twelve queries in order use the following relative durations.

1. Zero, H − 1, H, H + 1 and H + an offset from 500 through 1399.
2. H with a first-pulse watch on one random node.
3. T − 1, T and T + 1.
4. T plus the product of the first two source periods including selectors, then T plus an offset from 30 through 329.
5. \(2^{1536+i}+v\) with \(0\le v<200000\).

Check that every wire count advances by one at H and T. The first two source calendars realign at the fourth group's first deadline. The remaining calendars can contribute deliveries at other phases.

## Construction and proof of the reference

Work over the integers modulo 16. Write d for the number of digits subject to decay. For each row q choose an invertible binary matrix \(U_q\) by elementary row additions. Track its inverse with the inverse column operations. With successor r the d by d block B has parity

$$
B_q \bmod 2 = U_r J_q U_q^{-1}.
$$

One row per cycle uses the upper shift, with ones on the superdiagonal and zero elsewhere. All other J matrices are identities. Add independent positive even terms to each parity entry. On finite trials d equals the width and this block is the entire linear part. Biases vary by row.

Two payloads that agree modulo \(2^k\) keep that agreement under ADD and XOR. For \(0\le k<4\) their difference divided by \(2^k\), reduced modulo two, records disagreement at bit k. XOR flips the same bits in both values and ADD preserves the difference. A row map acts on this vector through its parity matrix. The intervening binary bases cancel in any d consecutive laps, leaving d shifts whose product is zero. Thus d laps add one guaranteed bit of agreement, beginning with k equal to zero. Four such intervals give equality at every digit. The argument also holds when the first interval starts partway through a row. A full cycle duration completes each row once.

### Persistent trials

Set d to width minus one. A changing coordinate system writes the payload as \((y,z)\), where z retains digits 1 through d and

$$
y=a_q x_0+\sum_{j=1}^{d} b_{qj}x_j.
$$

The multiplier a is odd and each b is zero or eight. Denote the coordinate matrix by \(F_q\) and its first row by \(f_q\). At row completion the ordinary linear part is

$$
F_r^{-1}
\begin{pmatrix}1&0\\ v_q&B_q\end{pmatrix}
F_q.
$$

An ordinary bias c adds \(f_r c\) to y. An ADD of h on digit j adds \(f_{qj}h\) using the controller active after row updates. XOR always addresses a digit with coefficient zero or eight. Its change modulo two equals h modulo two, giving the same additive rule for y. Consequently every difference in y survives forever under identical controls. When y agrees exactly, the difference in z follows the previous d-dimensional argument. Equality of y and z fixes all ordinary digits by invertibility of the odd multiplier.

To calculate y at an arbitrary cut, sum the entering value, the row bias contributions and each incoming wire separately. Row contributions repeat every receiver lap. A source with period P and stride D has repeating delivery offsets over PD ticks. For a distinct receiver of period Q, scan the source emission offsets over PDQ ticks to include the receiver phase. A self wire needs PD ticks. Advance the source pulse residue on each emission and include those reaching zero. Read the receiving form at the post-row phase on that tick. Multiply one period's contribution by the complete-period quotient and add contributions through the remainder. The reference checks this sum against y after the final replay as well.

### Whole-state evaluation

Find the first watched emission from the entering phase and cap the duration there if necessary. Let W be the largest \(4dP\) across the machines. At the cut \(s=\max(0,dt-W)\) locate each controller and age by modular arithmetic. Count row ends and emitting ends through the cut using whole laps and the remaining prefix, subtracting the prefix before entry. For entering and cut pulse totals A and C add \(\lfloor C/D\rfloor-\lfloor A/D\rfloor\) to the entering wire count.

At zero retain the supplied payloads. At a positive cut start the finite cases with zero payloads. For a persistent case take z equal to zero and set the first digit to \(a_q^{-1}y\) using the calendar sum. Replay the remaining ticks with ordinary integer arithmetic. Complete all due matrices from their pre-row digits, update controllers and counters, then apply selected wires in declaration order. The agreement bound makes every digit exact at the endpoint. A hit includes the absolute date and follows the entire simultaneous batch. Preserve the entering guest charges. This calculation uses the generated schedules and matrices directly.

## Checks and scoring

Run the first six queries through native execution and compare every state field and hit with the reference. A seventh native check starts from the reference at H − 1 and watches the final tick into H. For every network toggle bit one of the first wire's command value, recompute that tick from the same predecessor and require the mutated native answer to equal the mutated reference and differ from the original. The first changed command is delivered. Its result differs on the addressed digit, and all subsequent commands on that digit are bijective.

Build with `p.feedback(s)` under the default grant. Record the reason and require a null proof on refusal. For an accepted law, clone its proof, reconstruct with `p.verifyFeedback` and check both entry guards. Compare the reconstructed law with all twelve reference answers. Also require both guards to reject an increment of the first source pulse counter, require the verifier to throw for an incremented first receiver period (or an invalid proof type if absent), and require the edited program to reject the original proof. Verify that the input digest remains unchanged.

Award one point per network for all required comparisons and mutation checks passing with twelve feedback routes and zero native cuts. Every refusal, delegation or failure earns zero. Report credited networks out of 18, with family denominators 12 and 6. Keep all 216 feedback queries and 108 huge queries in the coverage denominators. Report the 126 ordinary native checks and the separate mutation totals. A mismatch or unexpected exception sets a nonzero exit status. A recorded refusal alone leaves the process successful.

Standard output is a single JSON line. The trial records include structural charges, accepted local methods or refusal reasons, coverage, failures and SHA-256 digests. Digests use compact JSON with recursively sorted object keys and BigInts represented as two-element arrays containing the string `BigInt` and decimal digits. Each input digest covers the declaration, entering state and ordered queries. Reference and feedback digests cover ordered state and hit pairs. Native digests include the joint watch. The aggregate input digest covers all trial input digests in order. The aggregate output digest covers the complete trial records. Wall time is excluded.
