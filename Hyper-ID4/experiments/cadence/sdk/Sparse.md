# Separated arrivals on irregular clocks

Consider a packing cell with at least two enabled lanes. Their feed periods exceed the service period d. Closed lanes are empty. Initially at most one parcel is present. If present, no enabled feed precedes the first service b, and the occupied lane receives its next arrival strictly after b. These are sufficient guards.

## Certifying separation

For two enabled streams $x_i=a+ip$ and $y_j=b'+jr$ with n and m pulses in the requested interval, count pairs satisfying $y_j\le x_i+w$. For each i the count is

$$\operatorname{clip}_{[0,m]}\left\lfloor\frac{a+w-b'+r+ip}{r}\right\rfloor.$$

This is the number of nonnegative j through the last allowed ordinal. Sum by splitting at the first nonnegative numerator and the first numerator at least mr. The middle sum is [Euclidean](Bulk.md), the head is zero, the tail constant. Subtract the total for $w=-d$ from that for $w=d-1$. The difference counts exactly pairs with $|x_i-y_j|<d$. A zero count excludes sharing any service interval. The computation uses the finite horizon, so two streams can qualify even if their distant futures collide.

An additional test handles periods divisible by d. Assign each arrival x to the service of ordinal $\lfloor(x+d-b)/d\rfloor$ starting at ordinal zero. This selects the first service strictly later than x. Each stream now has arithmetic progression ordinals with stride its period divided by d. Distinct first residues modulo the greatest common divisor of the two strides prove disjoint slots, including near arrivals on opposite sides of a service. Require a successful separation proof for every pair. The period condition already separates consecutive arrivals on one lane.

## Settlement

The initial parcel, if any, takes service b. Each subsequent arrival can occupy its lane until the next strictly later service. The separation guard ensures that service is available. Induction over service slots proves these choices coincide with round robin regardless of the input cursor. Every admission succeeds. Every arrival sees its own lane empty and leaves it occupied. A simultaneous service of another lane respects both rules.

Let D count services, A raw feeds and T their coincidences for this lane. Count as H shipments the initial parcel if served and the arrivals strictly preceding the final service, or zero if there was no service. Final stock equals starting stock plus A minus H. The last actual shipment determines the cursor. A rising full edge occurs at each enabled arrival whose lane capacity is one. The first shipment and first such arrival are given by selection on those progressions. No arrival blocks. Compute the minimum requested hit and settle again through the shortened horizon using the same separation certificate.

The lane has H occupied service pre-states and D minus H empty ones. Feed-only ticks have empty pre-state. All arrival post-states contain one parcel. Thus the total summary cost equals

$$(D-H+A-T)R(0)+(H+A)R(1).$$

A shipment never coincides with an arrival on its own lane. Use [common settlement](Bulk.md) for the other charges, for disabled feeds, and for the bus. The guard uses a quadratic number of stream pairs, each with at most two Euclidean floor sums. Arithmetic cost depends on operand lengths. Neither the joint period nor the number of arrivals sets the number of pairs. A close pair without a slot certificate causes fallback and poses no assertion about actual contention.
