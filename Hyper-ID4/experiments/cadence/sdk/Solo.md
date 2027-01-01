# One active lane

The guard requires packing enabled, exactly one enabled feed and every other lane empty. Other raw clocks may have arbitrary periods and phases. The service scan can ship from exactly one lane. Its initial position, capacity and contents are unrestricted. A shut feed still consumes guest calls and contributes telemetry. The lane math and the shared [settlement rules](Bulk.md) determine every reported field through the requested tick or earliest publication.

## Two clipped sequences

Write the positive relative arrival offsets as a+ip and service offsets as b+jd, with indices starting at zero. Q is initial occupancy and C is capacity. Service at a tie precedes admission. Write Yᵢ for occupancy just after arrival i, Zⱼ for occupancy just after service j and before a possible arrival at that tick.

If p ≤ d, every interval from one service inclusive to the next exclusive contains an arrival. Whenever a service empties the lane, one of those arrivals refills it. Thus every service following the first ships. Define I as one if Q is zero and a ≥ b, zero otherwise. This indicates whether the first service is idle. If p > d, each pair of successive arrivals has a service strictly between them. At most the first arrival can block. Define B as one if Q equals C and a < b, zero otherwise. Set B to zero in the first regime and I to zero in the second.

Let δ=d-p. Define two integer intercepts

$$ y=(Q+1+I-B)d+b-a-1, \qquad z=(Q+I-B)p+b-a-1. $$

With clip meaning projection to the closed interval shown, the sequences are

$$Y_i=\operatorname{clip}_{[1,C]}\left(\left\lfloor(y+i\delta)/d\right\rfloor\right), \qquad
Z_j=\operatorname{clip}_{[0,C-1]}\left(\left\lfloor(z+j\delta)/p\right\rfloor\right).$$

To see the intercepts, first count all arrivals through a+ip and subtract all services through that same tick. The result after adding Q+I-B is

$$Q+I-B+i+1-\left\lfloor(a+ip+d-b)/d\right\rfloor.$$

Use the integer identity −floor(x/d)=floor((d-1-x)/d) to obtain the raw Y formula. For Z count arrivals strictly before b+jd and subtract j+1, giving

$$Q+I-B+\left\lfloor(b+jd-1+p-a)/p\right\rfloor-j-1.$$

These expressions incorporate I at every arrival when the first service is idle and B at every service when the first arrival blocks. In either case the exceptional pulse precedes or coincides with the first observation that includes it.

To justify clipping, consider the recurrence between successive arrivals. In the p ≤ d regime there are zero or one service pulses between arrivals, including the right endpoint and excluding the left. Once the first idle correction is accounted for, the increments are zero or one before saturation. The first Y is obtained by serving any eligible first release and then admitting the arrival subject to capacity. A nondecreasing raw sequence, capped after every step at C, has exactly the same value as the raw sequence capped at the end. The service sequence has increments equal to arrivals between services minus one. They are nonnegative, and its upper limit is C-1 because service follows the capped queue and ships whenever it can. The first Z is the starting queue plus preceding arrivals, capped at C, then reduced by one unless empty. This establishes both formulas by induction.

For p > d, at least one service falls between successive arrivals. Once the first possible block is deducted, the raw Y increments are nonpositive, with a lower limit of one after the arrival. Every service interval contains at most one arrival. The Z increments are nonpositive, with a lower limit of zero. The first Y is the remaining queue after all prior and coincident services plus an admitted parcel unless blocked. The first Z is obtained by taking at most one preceding arrival and serving if occupied. Induction with the lower limit now proves the formulas. This also covers C=1. For equal periods δ vanishes and each sampled queue is constant.

## Ending state and guest clocks

Use the last pulse's corresponding Y or Z as final occupancy, choosing Y on a tie. Zero pulses leave the queue intact. Let A and D be arrival and service counts through that endpoint. For p ≤ d the shipments are D-min(I,D). For p > d use Q+A-min(B,A) minus final occupancy. Positive shipments move the turn to the lane following the active lane. Idle count increases by D less the number shipped.

Foundry summarizes the queue once before every distinct event in the union of this lane's arrivals and all services, plus once after each arrival. Pre-event occupancies are the initial queue followed by the prior post-event queues. Consequently, for compiled summary cost S and final occupancy q, the sum of these charges is

$$ S(Q)-S(q)+2\sum_i S(Y_i)+\sum_j S(Z_j)-\sum_{j\text{ tied}} S(Z_j). $$

The tie subtraction removes the intermediate value at a simultaneous service and arrival. The remaining adjustment charges depend on the number of concurrent arrivals and shipments. When p ≤ d each tie ships except the first service if that service is idle and a=b. When p > d a tie at arrival i ships exactly if y+iδ ≥ d. Indeed no other feed lies in the preceding service interval. Its pre-service occupancy is the previous Z or the initial queue at j=0, whose positivity is equivalent to this threshold. Tie indices form an arithmetic progression by the congruence in [Bulk](Bulk.md). The quantity y+iδ decreases, so a single rank counts the qualifying prefix.

For each clipped sequence, reverse the summation order if its slope is negative. The new slope is positive. Rank the indices where the numerator is strictly below the scaled lower and upper bounds to obtain a constant prefix, an interior floor path and a constant suffix. The weighted floor-sum identity in Bulk evaluates the interior. A zero slope or equal bounds needs one lookup. For negative numerators, JavaScript BigInt division truncates toward zero. In the endpoint evaluations, the subsequent lower bound is nonnegative and clips either convention to the same result. In the summation code the interior starts at a nonnegative numerator. Each active lane requires at most eleven weighted segments including its endpoints. Integer widths and Euclidean iteration counts affect the host cost. The implementation constructs no pulse list or joint phase table.

## First publications

A shipment first occurs at b when the queue starts occupied, otherwise at the first service strictly after a. For p > d a block can occur only at a, as determined by B. For p ≤ d the earliest block occurs at the first arrival index satisfying y+iδ ≥ (C+1)d, when the unclipped count first exceeds capacity. With zero slope a threshold is either reached immediately or never reached.

For a first rising full edge, the pre-tick queue must be below C. This rules out a service and replacement at a full queue on the same tick.

* With p ≤ d and Q < C, select the first index satisfying y+iδ ≥ Cd. All earlier post-arrival states were below capacity.
* With p ≤ d and Q=C, the queue finishes every arrival full. An actual rise requires a service strictly between arrivals or before the first arrival. Find the first service with no coincident feed, then the first arrival strictly after it. If the first service is tied and p divides d, every service ties. Otherwise a tied first service has an untied successor.
* With p > d the post-arrival levels are nonincreasing. Check the first arrival. It produces a rising edge exactly if Y₀=C and either Q < C or b < a. A later first rise can only occur at the second arrival, because the next feed has at least one service strictly before it since the first feed. Thus Y₁=C suffices in the remaining case.

An endpoint on the requested tick includes the publication. All other lane clocks are evaluated through that same tick.

## Checks

Run `node tests/solo.js` with the scheduler built. A tick model covers every pair of periods one through six, every phase pair, all legal initial occupancies for capacities 1, 2, 3, 4 and 15, and three first-hit predicates. The 79,380 comparisons check state, event and guest charges. Six additional cases use equal or adjacent large periods with endpoints up to the maximum unsigned 4,096-bit clock. When p=d+1 and both phases are zero, coincidence k starting from one has k more service pulses than arrivals up through that instant. The first Q-1 such ties ship, since the pre-service amount is max(0,Q-k). The tests use this independent count, conservation, exact call formulas and split composition. The sampled campaign uses direct ID4 execution on moderate intervals and a separate recurrence calculation on long intervals.
