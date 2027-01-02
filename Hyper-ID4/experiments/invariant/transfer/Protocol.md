# Moving coordinates under simultaneous writes

Run `node transfer/check.js KEY` from Invariant after `make native`. KEY is 32 hexadecimal digits. The all-zero key is for development. Freeze this directory and the compiler before drawing the evaluation key. Every trial uses its own counter starting at zero. Each choice modulo n takes the first eight hexadecimal digits of SHA-256 of the UTF-8 string `gauge1/key/kind/index/counter` modulo n, with a lowercase key and decimal integers. The generator fixes the choice order. There are eight indices from zero through seven in each of three strata. The declaration, entry and wide duration have a joint digest per trial. The six expected answers have a second digest. Both use compact JSON in insertion order with BigInts encoded as decimal strings ending in n.

## Construction

One receiver has three to five cyclic rows, starting in row zero at age zero. Its first row lasts one tick and the others last two to eight ticks. Even row indices emit. Each of ten independent width-zero sources has one emitting row with delay D and starts at age D minus one. The phase makes its first future pulse qualify. With stride a the delivery ticks are 1 + jDa for every nonnegative j. The delays are 2, 3, 5, 7, 11, 13, 17, 19, 23 and 29. The first five strides are one. The last five come from a rotating window in 17, 19, 23, 29, 31, 37, 41, 43. Counters and time start at large offsets.

All payload arithmetic takes place modulo sixteen. With r from four to six, write the physical state as $(u,m)$ with r ordinary digits and three memory digits. At row q use the coordinate

$$y=U_q u+H_q m.$$

Each $U_q$ and $A_q$ is a separate product of $5r$ elementary row additions. Inverse column operations construct $V_q$ and the generator checks $U_q V_q=I$. At completion let p denote the next row. Compute

$$
y'=A_q y+b_q,\qquad m'=F_q y+2B_q m+d_q,\qquad u'=V_p(y'-H_p m').
$$

The declaration contains the affine map from physical inputs to physical outputs obtained by evaluating zero and subtracting its image from each unit image. The generator supplies the compiler with the physical declaration and snapshot. The reference retains the generating coordinates.

The first three sources SET, ADD and XOR the second memory digit in that order. Its column of H vanishes. The fourth source writes the first memory digit. The fifth adds to the same digit. Four slower sources add to ordinary digits and the last adds to the third memory digit, which has an unrestricted column in H.

| Kind | First column of H | Fourth source |
| --- | --- | --- |
| 0 | Eight in every row | XOR with odd v |
| 1 | Four times odd entries | XOR with v equal to twice an odd number modulo sixteen |
| 2 | Odd entries | Ordered XOR v, ADD eight, XOR v with odd v |

For kinds zero and one the discrepancy $(x\oplus v)-x-v=-2(x\mathbin{\&}v)$ is divisible by two and four respectively. Multiplication by the selected column kills it. For kind two, adding eight flips the high bit and commutes with XOR. The complete triple adds eight. The two individual XORs have observable discrepancies, deliberately placing this stratum outside the per-write Observer condition. Each of the three wires keeps its own count. Admission through any explicit feedback method qualifies.

## Independent endpoint arithmetic

For duration T let L be the sum of receiver delays and $N=\max(0,\lfloor T/L\rfloor-4)$. Compute the persistent coordinate at cut NL. The autonomous affine lap $y\mapsto Ay+b$ is the chronological composition of all row maps. Raise it to N by squaring. For an affine map $(M,c)$ the square is $(M^2,Mc+c)$. All powers use the full exponent.

Each effective write adds the current coordinate image of its physical increment. Sum each stream separately by linearity. For period P its combined schedule with the receiver repeats after $k=P/\gcd(P,L)$ laps. Enumerate this schedule once, starting with zero, propagating each row with its linear part and inserting the mapped increments in chronological order. A simultaneous completion uses the successor coordinate for the delivery. Write $z_j$ for this contribution through j laps and $z_0=0$. With $N=hk+f$ and $0\le f<k$, the total for this stream is

$$A^f G^h(0)+z_f,\qquad G(x)=A^k x+z_k.$$

Add these vectors to the autonomous result. The enumeration uses the separate source periods and elementary matrix powers. It requires neither a global period table nor any compiler arithmetic.

For a positive cut choose zero memory and recover $u=V_0y$. At every subsequent complete batch the true and replacement states share y by the increment identities. Equal y at a row makes the memory difference transform by $2B_q$, gaining a factor of two. All ordered memory writes preserve congruence modulo every power of two up to sixteen. Four row completions suffice for equal memory and hence equal physical payload. Reserving four full laps supplies at least four completions. At a zero cut retain the actual input. Execute each remaining tick literally using the declared matrices followed by selected wires in declaration order.

A source advances by the quotient and remainder of $(D-1+T)/D$, incrementing both counters by the quotient. Each wire adds zero at duration zero and $1+\lfloor(T-1)/P\rfloor$ otherwise. Receiver counters accumulate N lap totals and the literal suffix. The watch on receiver zero hits at relative tick one, including all ties. Its absolute timestamp is the entering time plus one and lanes are empty. Calls and clocks remain unchanged.

## Scoring

Each trial has six full state and hit queries. Durations are zero, one, 2617, $10^{18}$, $2^{1024}$ plus a 16-bit offset and a watched $10^{18}$. The reference computes every answer including those for refused declarations. Each case checks native execution at the three bounded durations and with the same watch at 2617. Swapping the initial SET and odd ADD must change the first-tick payload. The following XOR is bijective and preserves the difference.

Use explicit default-budget feedback. A refusal requires a null proof and contributes six unanswered queries, including two distant endpoints. An acceptance requires matching guards, detached proof reconstruction and rejection of a flipped SET operand in the exported proof. The rechecked runner must return the feedback route and exact semantic results on all six queries from the unchanged input. Any exception or failed assertion counts as a mismatch and causes a nonzero exit after the panel. JSON records the individual digests, methods or refusal reasons, stratum totals, check counts and coverage across 24 declarations, 144 queries and 48 unwatched distant endpoints. Interpret coverage only with zero mismatches. These trials measure transfer within a deliberately structured family. They provide no timing data or estimate for unrestricted networks.
