# Mixed clock campaign

Run `node lab/mixed.js "$seed"` from the Spectrum directory with the registered 32 hexadecimal digits. Use 32 zeroes for development. The campaign generates twelve indexed graphs from the supplied key. It emits one line of JSON, records every failure and exits with a failing status if any graph fails. Preserve the entire first evaluation ledger. SHA-256 binds each generated input, proof and sequence of answers. The ledger omits elapsed times.

## Coupling

One machine completes a row and emits a pulse every tick. A random cyclic ordering gives each digit one neighbour. In ring order, digit \(i\) receives

\[
y_i=(a_i x_i+b_i x_{i+1}+c_i)\bmod 16
\]

with subscripts modulo five. Each diagonal coefficient is odd, each neighbour coefficient is 2 modulo 4 and each bias ranges over the sixteen residues. The directed cycle connects all five digits. The row reads the old state simultaneously. Each digit has a self-wire applying XOR by 3 or 11 after the row. The generator shuffles the ring, selector assignment and wire order. It uses periods 11, 13, 17, 19 and 23 exactly once per graph. The initial pulse count determines the phases for the selected first arrivals. The index cycles through groups of two to five wires forced to coincide on a randomly selected tick from 2 through 10. Other wires may coincide there too.

At every tick through 128, the lab evolves all 32 subsets of enabled wires from the same starting digits. A subset difference transform subtracts the response without each wire from the response with it. Each observed nonzero difference must have a mask in the proof's active set. Each graph must exhibit a nonzero two-wire difference. The ledger counts distinct pairs witnessed on that graph. The lab also recombines the literal subset trajectories using the claimed terms and checks all five digits against the full trajectory at every tick.

## Independent long deadlines

The joint schedule repeats every \(L=11\cdot13\cdot17\cdot19\cdot23=1,062,347\) ticks. Each bit of an odd multiple carries its own input bit forward by XOR with a function of lower bits. The even coefficient admits only lower neighbour bits at that position. Addition contributes a carry determined by lower bits, and scheduled XOR contributes a fixed bit. Composition preserves this property over one schedule lap.

The low bits repeat after two laps since the lap adds a constant bit vector over the binary field. Once all lower bits repeat after \(q\) laps, bit values in the next layer receive the same XOR increment in each successive block of \(q\) laps. Two such increments cancel. Thus the digit period divides \(16L\) ticks. The scalar reference explicitly simulates 16,997,552 ticks, checking the residues modulo 2, 4, 8 and 16 after 2, 4, 8 and 16 laps respectively.

A packed array holds the five scheduled XOR masks at each tick of a single lap. Five scalar registers execute the row and then the selected edits at every tick. The reference records digits at requested remainders modulo \(16L\). It advances time, rounds and pulses by the entire deadline. A wire with first delivery \(f\) and stride \(d\) adds zero to its count before \(f\), then adds \(1+\lfloor(t-f)/d\rfloor\). Calls, clocks, row and age retain their initial values.

## Scoring

For each graph require an accepted `Interactions` law with period \(L\) and successful proof import. Record Axis admission and refusal reason on the same input. Two separate proof edits change an interaction valuation and a pair coefficient. Verification must reject each edited proof.

The six bounded requests use zero, the three ticks around the selected tie, 128 and 4093. The frozen Axis campaign's literal interpreter checks the scalar reference at these stops. Spectrum native, automatic, explicit and imported execution each undergo a full state and hit comparison. Native execution must report zero skipped ticks.

Each graph receives one deadline with a random bit length from 1024 through 4095 and a 256-bit random suffix. The remaining three requests fall immediately before, on and after that deadline's preceding or equal multiple of \(16L\). At every giant deadline all three Spectrum paths must use feedback and agree with the scalar reference. Each graph checks input and proof integrity.

A complete pass has twelve admissions and wrap checks, 72 bounded requests, 48 giant requests, 432 route comparisons and 24 rejected proof mutations. The subset checks and literal cross-checks are additional assertions. Axis outcomes are reported separately. The sample covers these connected five-digit rings and these deadlines.
