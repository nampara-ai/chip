# Ordered finite-memory campaign

Run `node lab/memory.js <seed>` from the Residue directory. The [driver](../lab/memory.js) accepts a lowercase 32-digit hexadecimal key. Development used 32 zeroes and the two public Spectrum keys. Each indexed graph consumes the first 32 bits of SHA-256 of the JSON array containing the domain string `residue-phase-memory-v1`, the key, graph index and zero-based draw counter. Each draw reduces modulo the requested range. Use the registered evaluation key once and retain all 32 records, including refusals and errors. The JSON line records outcome and input digests. Big integers serialize as decimal strings ending in n.

## Programs

Each graph has a receiver with a self wire, four autonomous external sources and six payload wires in shuffled order. External payloads have one to three digits with additive translations at each row completion. Each external controller emits once per lap. A source provides a tied SET and nonzero ADD on digit zero, except in the invertible controls. Other commands use XOR. Ticks complete every due row, then deliver all selected wires in declaration order. Snapshots include independent phases, nonzero count offsets, initial ages, pulse counts exceeding machine word size and nonzero accounting fields.

For indices 0 through 26 the selector divisors permute 79, 83, 89, 97 and 101. Index 27 uses 1009, 1013, 1019, 1021 and 1031. Indices 28 through 31 use the latter list with the forced source divisor changed to one. Even the three remaining external streams have relatively prime selectors each exceeding 78. Their delivery schedules are progressions with strides equal to their selector times their lap duration. Any common period divisible by those strides exceeds 262,144 ticks. The test checks the reported schedule against this lower threshold.

### Ordered basis changes

Indices 0 through 23 use width w from four through ten and three to five cyclic rows. Each phase q has an invertible binary matrix B(q) and inverse C(q). The first eight graphs use identity, the next eight use permutations, and the last eight also use randomly generated row additions. Phase zero uses identity in all graphs. The transformations preserve digit zero and its dual. Each row has binary linear part

    B(next) T(q) C(q).

T is lower triangular with a unit diagonal except at one strict phase. That phase has a zero diagonal and ones immediately below it. The physical entries add arbitrary even values modulo sixteen and the biases are arbitrary. The generator multiplies back to check the inverse and the triangular representation. Each graph has invertible binary rows which can be repeated indefinitely under unrestricted row choice. A proof that allows arbitrary order therefore loses the required information.

For any two payloads agreeing modulo 2^j, take the binary difference in their next bit plane. In current coordinates apply C(q) to this difference. Each completion acts by T(q). ADD and XOR preserve the bit difference, since the lower j bits agree and both operands experience the same command. SET clears its selected difference bit. Every SET here targets digit zero, which agrees in physical and transformed coordinates. Therefore any prefix of zero coordinates remains zero. The strict phase extends this prefix by at least one digit while a difference remains. An interval of w full receiver lap durations contains w strict completions for every starting age. Hence the payloads agree modulo 2^(j+1) after that interval. Repeating four times gives full equality.

### Invertible controls

Indices 24 through 26 make every row triangular with odd diagonal modulo two and replace SET with XOR. Each physical row is a bijection modulo sixteen because its determinant is odd. XOR and ADD are bijections too. Two distinct payloads with equal controls remain distinct at every tick. Check that a one-bit perturbation survives a bounded run. A memory certificate fails this test. Other exact solver types may accept.

### Tight erasure

Index 27 cycles through identity linear parts and one shift A mapping x to (2x_last, x_0, ..., x_penultimate). Biases cancel for differences. Entry follows the shift at age zero. All selectors delay their first delivery for at least 1009 pulses and the experiment's first 4w laps occupy at most 1000 ticks. Since A^w=2I, a unit perturbation on digit zero gives a difference of eight in the last digit one tick before the final shift and zero immediately afterwards. This witnesses the sharp threshold for that entry. For later intervals including commands, A reduced modulo two is a strict shift. The bit-plane argument still gives the 4w-lap bound.

### Forced resets between completions

Indices 28 through 31 have two receiver digits and a single periodic row with delay D between four and eight ticks. An external machine sets the first digit and adds to it in fixed order once per period, strictly between consecutive completions. The linear part is upper triangular with an odd leading diagonal and an odd off-diagonal. The second digit evolves by twice an odd coefficient plus an odd bias. XOR commands on the second digit preserve congruence modulo every power of two. Four completions force the second digit to agree. The following scheduled reset forces agreement on the first digit before the next completion. The reference retains eight periods.

During the first five completions all XOR selectors are silent. Immediately after the first completion the second digit is odd. Replacing it with zero at that cut leaves a difference of eight just before the fifth completion, by three subsequent multiplications by twice an odd number. The first digits agree just before that completion. The odd coupling therefore transfers a difference of eight into the first digit at the fifth completion, lasting until the next reset. The driver explicitly checks this failure of an artificially shortened calculation, including the boundary before the reset and the reset tick itself.

## Independent deadlines

The reference uses the family arguments above. It computes each controller's elapsed laps by integer division followed by a residual row scan from the entering phase and age. Each external source adds the full-lap bias sum times elapsed laps, followed by partial biases. Wire totals follow from differences of phase-adjusted integer quotients. Controllers and pulse counts are payload independent. At the cut one reference suffix before the target, replace the receiver payload by zero, then separately by all fifteens. Interpret the suffix tick by tick in physical coordinates and require identical complete results. Also compare every field other than the receiver payload with the direct calendar at the deadline. The bound applies to all payloads, including the true discarded one. The two fill checks challenge the implementation.

Each bounded comparison starts with a full direct tick loop. Stops cover the initial clock, first source pulse, adjacent ticks, a watch through that pulse, suffix boundaries and a longer interval where a cut is possible. Compare the native worker with skipping disabled, the automatic session, explicit feedback and certificate replay where admitted. Querying the original law on an edited negative-control entry requires its guard. Check a deliberate reversal of the tie order at a bounded tick on 28 graphs.

The 29 positive programs require a Memory law, probe agreement and matching certificate import. Challenge depth, retained rows and required resets separately. Require a tape grant of one to refuse. Check the tick before, at and after a distant tied delivery chosen below a keyed power of two plus a 256-bit offset. Check the maximum end time 2^4096−1 and rejection of the next tick. Verify that a direct predecessor step reaches the giant tie and that reversing the tie order changes its outcome. Test a distant watched query, resume from a separate calculated checkpoint and rebuild after editing the payload and a source pulse phase. Frozen Spectrum receives the same inputs. Its acceptance and reason are recorded, and accepted positive laws owe the four large endpoints.

The ledger counts five giant deadlines per positive case, including the edited query. Probed runs, resumptions and giant watches contribute separate comparisons. The digest binds the observed routes and checked answers. Any failed check returns a failing process status. This campaign measures exact answers and coverage. Timing is a separate experiment.
