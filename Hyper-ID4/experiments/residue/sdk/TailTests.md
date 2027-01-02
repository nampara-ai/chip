# Tail feedback campaign

Run `node lab/tail.js "$seed"` from the Residue directory. Supply 32 lowercase hexadecimal digits. Use 32 zeroes for development. The driver generates all twelve indexed graphs, emits one JSON line and returns a failure status if any graph fails. Keep every row. SHA-256 binds the generator input, subset responses, certificate and answer sequence. Elapsed time stays outside the ledger.

## Machine and schedule

Four cases each use \(k=4,5,6\) transient digits. The generator shuffles the physical locations of these digits and one persistent digit. It also shuffles wire order. The oracle keeps the logical order. The compiler receives the executable declaration and state.

One machine completes its sole row and emits a pulse every tick. Write \(P_t\) for the persistent digit and \(Y_{i,t}\) for transient digit \(i\) after tick \(t\). Tick zero denotes the entering state. Each transition reads the previous digits simultaneously and reduces products and sums modulo 16.

\[
\begin{aligned}
P_{t+1} &= dP_t+c+eY_{k-1,t},\\
Z_{0,t+1} &= a_0P_t+b_0,\\
Z_{i,t+1} &= a_iY_{i-1,t}+b_i \quad (1\le i<k).
\end{aligned}
\]

The multipliers \(d,a_i\) are odd, \(e\) is 4 or 12 and the biases range over all digits. Wire \(i\) applies XOR by \(m_i\) to \(Z_{i,t+1}\) on its selected pulses. This gives \(Y_{i,t+1}\). Each wire selects a distinct prime stride \(q_i\) from 43, 47, 53, 59, 61, 67, 71, 73, 79 and 83 and a distinct mask from 1, 3, 5, 9, 11 and 13. First deliveries fall on consecutive relative ticks \(H+i\) with \(8\le H\le31\). The phases include the entering pulse count. Let \(A=H+k-1\) and \(L=\prod_i q_i\).

The parity of \(P_t\) depends on the entering parity at every tick. A difference divisible by four in one transient digit moves through the remaining shift stages under shared deliveries. Its contribution to \(P\) vanishes because \(4e\) is divisible by 16. Initially each transient digit supports four such differences. Each tick eliminates the last stage and shifts the surviving differences by odd multipliers. The lab checks the resulting certificate sizes in bits \(2k,2k-2,\ldots,0\) and the retained length \(k\).

## Switch witnesses

The lab enables each of the 16 subsets of the first four wires. Any remaining wires stay enabled. It physically filters the declarations and entering counts, then executes the frozen Axis literal interpreter to \(A\) and \(A+1\). Every subset starts from the same payload. For subset \(S\), let \(y_S\) be the last transient digit at \(A\), and \(p_S\) the persistent digit at \(A+1\). Require

\[
\begin{aligned}
\sum_{S\subseteq\{0,1,2,3\}}(-1)^{4-|S|} y_S &\equiv 8 \pmod {16},\\
p_{\{0,1\}}-p_{\{0\}}-p_{\{1\}}+p_{\emptyset} &\equiv 8 \pmod {16},\\
p_{\{0\}}-p_{\emptyset} &\equiv 4 \pmod 8.
\end{aligned}
\]

The staggered pulses act on the same value as it moves along the chain. The first switch flips its parity. Modulo four each odd XOR sends \(x\) to \(m_i-x\). This gives a pair difference of two modulo four, preserved by the remaining odd maps. The feedback coefficient carries this difference into \(P\) one tick later.

For the fourth difference, consider the input \(x\) to switch 3 as a function of the first three switches. Its bottom bit is their parity plus a constant over the binary field. Its second bit is affine in the switches. Its third bit has degree at most two. Indeed, odd affine digit maps preserve each bit by XOR with a function of lower bits, and the scheduled edits XOR in linear functions. The switch increment is

\[
(x\mathbin{\mathrm{xor}}m_3)-x=m_3-2(x\mathbin{\mathrm{and}}m_3).
\]

In the three-way integer difference of \(x\mathbin{\mathrm{and}}m_3\), parity contributes \(4\) modulo eight. The second bit contributes a multiple of eight since the three-way difference of an affine Boolean value is divisible by four. The third bit also contributes a multiple of eight since its three-way difference is even. Thus the fourth switch gives 8 modulo 16. Subsequent fixed odd affine maps preserve this value. A fixed XOR adds a multiple of 16 to the fourth difference by the same bit argument with four switches.

## Independent endpoint calculation

The oracle uses a histogram of exact pulse patterns. Reduction modulo four gives \(P_{t+1}=dP_t+c\) with period dividing four. For \(t=A+u\), the last transient digit descends from \(P_{H-1+u}\). Its path crosses wire \(i\) at tick \(H+i+u\). The wire fires there exactly when \(q_i\) divides \(u\). The oracle tabulates the last digit modulo four for every subset of the \(k\) wires and every residue \(u\bmod 4\), using the literal XOR operation at each selected stage.

The first pulse contribution reaches \(P\) at \(A+1\). A short silent run gives \(P_A\). For a deadline \(A+n\), group \(0\le u<n\) by the exact set of divisors and residue \(r=u\bmod4\). For each proposed subset \(S\), put \(h=\prod_{i\in S}q_i\). The offsets divisible by all these strides with residue \(r\) start at \(h(hr\bmod4)\) and repeat every \(4h\), since \(h^2\equiv1\bmod4\). Process supersets first and subtract their exact counts. Check nonnegativity and total count \(n\).

Each cell now supplies its multiplicity in the sum

\[
P_{A+n}=d^nP_A+\sum_{u=0}^{n-1} d^{n-1-u}(c+eY_{k-1,A+u})\pmod {16}.
\]

The power depends on \(u\bmod4\) since \(d^4\equiv1\bmod16\). The multiplier \(e\) makes the tabulated low two bits sufficient. To recover every transient digit at the deadline, undo the last \(k\) persistent updates with inverse \(d^3\). For each \(i\), start at \(P_{A+n-i-1}\) and apply the exact chain through stage \(i\). The condition \(H-1\ge k\) guarantees complete chains even for the earliest inverse steps. Deadlines before \(A\) use the direct scalar recurrence. Each wire counts pulses from its first delivery at its own stride. The oracle advances time, pulses and rounds by the full deadline.

For a second check, the forcing of \(P\) repeats every \(4L\) ticks from tick \(k\) onward. The multiplier over this interval is one modulo 16. The net increment is divisible by four since \(P\) repeats modulo four. Four intervals cancel the increment. Thus the entire payload repeats after \(16L\) from tick \(2k\) onward. At a large translated pair of deadlines \(B,B+1\) with \(B\equiv A\bmod 16L\), the histogram oracle must recover every literal subset payload at \(A,A+1\), including both interaction witnesses.

## Scoring

Choose a deadline \(W\) with a random length from 1024 through 4095 bits and a 256-bit random suffix. Set \(B=W-(W\bmod 16L)+A\).

* Require a `Tail` admission with period \(L\), the stated sizes and length, and \(1+k+\binom{k}{2}\) terms. Record Spectrum admission and refusal reason on identical input. Import the certificate and check equality. Two independent edits shorten the retained length and toggle a matrix coefficient. Verification must reject each modified certificate.
* Query \(0,H-1,H,A-1,A,A+1,4093,99991\). Compare native, automatic, explicit and imported execution against the independent state and hit. Native execution must skip zero ticks. The first seven requests also undergo literal execution.
* Query \(B-1,B,B+1\), the largest legal remaining time and \(W\). Repeat \(W\) with the entering persistent low bit flipped. Require both laws to match the edit and verify that the output parity changes. All three giant execution paths must report feedback. Cross-check every giant oracle answer by literal execution of its last 37 ticks from an independently computed predecessor.
* Check input and certificate integrity. Require a guard miss for a shifted entering pulse count and an overflow error one tick above the time ceiling.

A full pass gives twelve admissions, twelve fourth-order witnesses, twelve pair witnesses, 96 bounded and 72 giant requests, 600 route comparisons and 24 rejected proof edits. The subset and literal cross-checks are additional assertions.
