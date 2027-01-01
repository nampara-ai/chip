# Independent clocks and exact guest work

A cell has a raw service clock and a raw arrival clock per lane. Each period and phase is an integer. The execution interval is open at the initial time and closed at the requested time. Service evaluates the old queues. Arrivals then update the queues, including on service ticks. The observable boundary is after the complete factory tick.

The bulk projection covers a disabled packer with arbitrary current queues and gate settings. It also covers a running packer with every queue empty and every arrival gate disabled. Both guards imply zero shipments throughout the interval. The [single live lane projection](Solo.md) reuses the arithmetic below.

## Rank, selection and coincidences

Write a clock's period as p and phase as f. From absolute time s its next pulse lies at positive relative offset a given by p minus the least nonnegative residue of s+f modulo p. The pulse with zero-based ordinal j lies at a+jp. The count strictly below a relative bound E is

$$R(E,a,p)=\max(0,\lceil(E-a)/p\rceil).$$

This follows by counting nonnegative j satisfying jp less than E-a. For a closed relative horizon H use E=H+1. All implementation divisions in rank have nonnegative numerators and positive denominators on the division branch.

Let the service clock have first offset b and period d. An arrival j coincides with service precisely when

$$p j \equiv b-a \pmod d.$$

Put g equal to the greatest common divisor of p and d. The Euclidean loop maintains the coefficient u of p in its running linear combination of the two periods. At termination up is congruent to g modulo d. If g fails to divide b-a the clocks have no coincidence. Otherwise the least nonnegative simultaneous arrival index and stride are

$$j_0 = \bigl(u (b-a)/g\bigr) \bmod (d/g), \qquad h=d/g.$$

After dividing by g, p/g and d/g are coprime, proving uniqueness modulo h. The positive offsets imply a matching service exists at every selected arrival. With A arrivals the exact tie count is R(A,j₀,h). This avoids constructing the joint period.

## Dispatch-free evolution

Take starting occupancy q and capacity C. For an open gate the queue takes the first G=min(A,C-q) arrivals, then blocks A-G. For a shut gate G and the blocked increment are both zero. A rising full edge can occur on the open gate's arrival with zero-based index C-q-1 when q is less than C. Its first block is at index C-q. Select the earliest valid timestamp among lanes within the requested horizon and include every matching lane in order. Recount every clock up to this timestamp inclusively. This also keeps simultaneous raw telemetry exact. A running packer under this guard records one idle event per service.

## Summing a compiled digit cost

For each position with radix weight r equal to a power of sixteen through capacity, let f be the verified summary cost table for the capacity digit at that position. Index f by the corresponding queue digit. The checker has established independence from incoming occupied and matched flags. Let S(x) be the sum of those table lookups over the digits. Neither the values of f nor their step locations are required in advance.

For an arithmetic floor path x(j) equal to floor((aj+b)/m), consider the sum of f over its position-r digits. The identity

$$ f(v)=f(0)+\sum_{i=1}^{15}(f(i)-f(i-1))[v\ge i] $$

holds by telescoping, with brackets denoting a zero or one indicator. For whole nonnegative x the threshold indicator for this digit equals

$$ \left\lfloor\frac{x+(16-i)r}{16r}\right\rfloor-\left\lfloor\frac{x}{16r}\right\rfloor. $$

Substituting x(j) removes the nested floor by multiplying each outside shift and denominator by m. Indeed for any integer k and positive integer D the inequalities floor(y)+k ≥ Dv and y+k ≥ Dv are equivalent for integer v. Every weighted digit sum is therefore a linear combination of terms of the form

$$ F(n,m,a,b)=\sum_{j=0}^{n-1} \left\lfloor\frac{aj+b}{m}\right\rfloor. $$

The implementation first removes whole multiples of m from a and b, adding their contributions using the sums of j and of one. Now 0 ≤ a,b < m. Write an+b=mN+B with 0 ≤ B < m. A zero N terminates. Otherwise a is positive. Count the pairs of indices j and levels k satisfying 0 ≤ j < n and 1 ≤ k ≤ N and mk ≤ aj+b. For each k the count of j equals floor((an+b-mk)/a). Reversing the k order proves

$$F(n,m,a,b)=F(N,a,m,B)$$

for the normalized arguments. The next denominator a is smaller and all arguments remain nonnegative. This proves termination and the exact value. All arithmetic on times, ranks, charges and products uses BigInt.

## Where the summaries occur

For each raw arrival charge the summary of its pre-state and its post-state. During the first G arrivals those states are q+j and q+j+1. Later both are q+G. For service ordinal k the queue seen before arrivals is

$$q+\min\left(G,\left\lfloor\frac{b-1+p-a+kd}{p}\right\rfloor\right).$$

The minus one excludes a same-tick arrival. The service prefix with the floor below G has length given by rank at Gp, capped by the service count. Its complement uses constant q+G. Subtract one pre-summary at each coincidence, since the service scan already supplied it. The tie ordinals before G are an arithmetic progression and later ties again have constant value. Thus each lane requires at most four weighted path sums plus one constant contribution. This upper bound is independent of elapsed time, number of pulses and queue capacity.

## Common settlement

Let D be the number of service pulses, A a lane's raw arrivals, T its service coincidences, H its shipments and J the shipments at arrival ticks. Foundry calls one service signal per service pulse across the cell, and one dispatch per lane per service. Each lane receives a signal, admission and edge test per raw arrival. It calls digit adjustment at the union of arrivals and its shipments and calls digit summary once per service-or-arrival tick, plus once after every arrival.

For width w the lane contributes exactly

$$D + 3A + w\bigl(D+2A-T+A+H-J\bigr)$$

guest calls. The cell also has D service signal calls. Multiply each fixed part by the verified guest charges. Include the dispatch surcharge on H selections, and use the weighted sums for summary charges. The digit adjustment price has the verified form base plus flux times outgoing borrow minus outgoing carry. For a radix boundary B=16,256,… the queue's update changes floor(q/B) by precisely outgoing carry minus outgoing borrow. This follows by summing the digit equations below B, cancelling each internal transfer. At a simultaneous arrival and shipment the queue may remain unchanged, giving zero net boundary flow. The adjustment correction for the interval therefore depends solely on initial and final floor differences, with a negative sign on growth. This identity holds for arbitrary intervening rises and falls.

Conservation gives blocked increment A-H+q-Q for an enabled lane whose final occupancy is Q. Disabled feeds create no blocks. Each raw service adds eight to the four-bit bus. Raw arrival i adds twice the lane index plus one. Reduce the total modulo sixteen. These are logical ID4 charges and state changes. Physical host work is bounded by a fixed number of Euclidean sums per digit and per pair of clocks, with integer cost depending on operand length.

## Checks

Run `node tests/bulk.js`. Its fixed checks compare 179,712 Euclidean sums with direct addition and 896 weighted paths using independently varied price tables. A 4,096-bit endpoint test explicitly accounts for all 65,535 admitted arrivals, charging each intervening service stretch and counting every digit carry independently. The campaign compares projected state, ties, logical calls and guest clocks against direct Foundry execution, checks split composition and tests distant answers against the earlier recurrence mechanism on bounded-period cases. The CLI accepts a seed and draw count. Caller-visible counter range checks reside at the scheduler boundary.
