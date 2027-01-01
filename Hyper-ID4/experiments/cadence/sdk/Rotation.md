# Certified round-robin projection

[Rotation](../web/rotate.js) projects an interval with the packer on, at least two enabled lanes and every disabled lane empty. The additional guard below proves that the proposed next enabled lane has stock at every service through the requested endpoint. A failed guard returns control to the caller with state untouched. Recheck after each external edit.

## Service assignment and availability

All offsets are relative to the exclusive start. Write H for the inclusive horizon, b for the next service offset and d for its period. List the m enabled lanes in cyclic order starting at the current turn, using indices from zero. Set K=md and write

$$o_r=b+rd,\qquad 0\le r<m.$$

The proposed service slots for lane u occur at $F+jK$ with $F=o_u$ and $j\ge0$. In particular $1\le F\le K$. Its arrivals occur at $a+ip$ with $1\le a\le p$. Denote starting stock by q and capacity by C. Use the [rank](Bulk.md) $R(E,a,p)$ counting offsets strictly below E. Define

$$\delta=K-p,\quad e=[p>K][q=C][a<F],\quad z=(q-e)p+F-a-1.$$

For $N=R(H+1,F,K)>0$ the guard is

$$z+\min(0,(N-1)\delta)\ge0.$$

A lane with zero visits passes. To prove this, suppose all its proposed visits ship. The nominal stock just after removing the parcel at visit j and before admitting any simultaneous feed is

$$q-e+R(F+jK,a,p)-(j+1)=\left\lfloor\frac{z+j\delta}{p}\right\rfloor.$$

The strict rank enforces the ordering at a tie. Availability requires a nonnegative remainder. The numerator is affine in j, so its minimum lies at an endpoint.

* With $p>K$ there is at most one feed before F. It blocks precisely when e is one. Every interval from a visit inclusive to the next visit exclusive contains at most one feed. A successful shipment makes room for it. Induction up to the first shortage proves the nominal formula exactly and identifies every possible block.
* With $p\le K$ the nominal numerator is nondecreasing. The first visit can ship exactly when nominal stock before removal is positive, since clipping to capacity preserves positivity for $C\ge1$. Every subsequent visit has at least one replenishment since the prior removal, including a feed tied to that removal. Clipping preserves availability.

These lane proofs imply the proposed schedule by induction on global service ordinal. Disabled lanes stay empty. The cursor scans to the next enabled lane, whose stock is positive under the guard. The shipment moves the cursor to the following physical index. Thus every service ships, and after D positive services the cursor follows the enabled lane at ordinal $(D-1)\bmod m$. With D zero the cursor stays unchanged. This proof includes capacity one, when a simultaneous feed can restore the parcel after a shipment and a simultaneous feed at an empty queue cannot supply that shipment.

## Arrival samples and endpoint

Set $y=(q+1-e)K+F-a-1$. At arrival i the nominal post-tick count is

$$q-e+i+1-R(a+ip+1,F,K)=\left\lfloor\frac{y+i\delta}{K}\right\rfloor.$$

Clip this value to $[1,C]$ to obtain $Y_i$. For slow feeds ($p>K$), e accounts for the sole possible block and availability ensures each admitted feed ends with positive stock. For fast or equal feeds ($p\le K$), at most one assigned visit lies between successive feeds, with the right endpoint included and left excluded. The nominal count stays constant or rises by one. Once full, every subsequent feed ends full, proving the clipping formula. Equal periods give constant arrival samples.

Through the selected stopping time let A count feeds and L count assigned visits. Set M to one if a visit occurred and the last visit strictly follows the last feed, including the case of zero feeds. Otherwise M is zero. The final stock is

$$Q=\min(q+A-L-\min(e,A), C-M).$$

For slow feeds conservation gives the first argument, which respects the second bound since a last unfilled removal leaves at most $C-1$. For fast or equal feeds at most one visit can occur after the last feed or before the first feed. Subtracting that final removal, if present, from the clipped arrival sample or initial stock proves the formula. A tie ends with admission and has M zero.

## First publications

A lane's first shipment is at F. Its first block is at a when e is one. Otherwise the first nominal post-feed count exceeding C identifies the first block. Up to that event the nominal count is exact. At that event a parcel encounters a full queue after any removal. For stock initially below C, the first nominal count reaching C identifies the first rising full edge. In each threshold test with target B, take index zero if $y\ge BK$. If the threshold starts above y and $\delta>0$, use $R(BK,y,\delta)$. With nonpositive drift a missed initial threshold stays out of reach.

For stock initially full, a rising full edge requires pre-tick stock strictly below capacity. A tied visit and refill from full has equal pre-tick and post-tick stock.

* With $p\le K$, every feed ends full. Select the first assigned visit without a simultaneous feed, then the first feed strictly after that visit. If F ties and p divides K, every visit ties. If F ties and p fails to divide K, the next visit is untied.
* With $p>K$, take the first arrival strictly after F, at index $R(F+1,a,p)$. An arrival tied to a visit cannot raise stock to C since it removes and replaces one parcel. If the candidate ties and K divides p, all later arrivals tie. Otherwise advance one feed on a tie. The resulting untied feed follows an unfilled removal, since successive feeds are separated by strictly more than K ticks. It gives a rise exactly when $y+i\delta\ge CK$. The post-feed counts are nonincreasing, so a failed test rules out all later rises.

Keep the earliest candidate within the horizon and all matching lane indices in physical order. Evaluate the entire cell through that tick inclusively. The guard covers the original horizon even when the watch would shorten it.

## Exact digit charges at every service

Let S be the compiled summary cost from [Bulk](Bulk.md). Each lane pays one pre-summary per distinct tick in the union of all services and its feeds, plus a post-summary at each feed. Between these ticks its queue is constant. Replacing the pre-sum by the post-sum adds the endpoint correction $S(q)-S(Q)$. Write $V_{rj}$ for this lane's stock after the complete service tick at $o_r+jK$, including any feed. The total charge is

$$S(q)-S(Q)+2\sum_i S(Y_i)+\sum_{r,j} S(V_{rj})-\sum_{i\text{ tied to any service}}S(Y_i).$$

The last sum removes the duplicate post-tick sample at a coincidence. The congruence calculation in Bulk supplies those arrival indices as a progression. Intersecting with the lane's own assigned visits separately gives the number of simultaneous removals and feeds for the adjustment calls. Common settlement uses those two counts, L, A, Q and the charge above. Disabled lanes use the empty-queue rule with their raw signal clocks intact.

At phase r of round j the number of assigned removals through this tick is $j+[r\ge u]$. Adding all feeds through the tick gives a nominal stock

$$B_r=(q+1-e-[r\ge u])p+o_r-a,\qquad
X_{rj}=\left\lfloor\frac{B_r+j\delta}{p}\right\rfloor.$$

Start with the sum of S over X clipped to $[0,C]$. The [clipped sequence calculation](Solo.md) evaluates this sum and both arrival sums. Write $\Delta=S(C-1)-S(C)$.

For slow feeds the sole correction occurs when e is one and $o_r<a$. At j zero the early block has yet to occur. The nominal sample is $C-1$ and the actual sample is C, so subtract $\Delta$ once. Here $a<F\le K$, ensuring every subsequent round has passed the block.

For fast or equal feeds the endpoint formula at each service gives $V_{rj}=\min(X_{rj},C-M_{rj})$. The correction is $+\Delta$ precisely where $X_{rj}\ge C$ and the latest assigned removal still awaits replenishment. For each r the threshold selects a suffix beginning at $R(Cp,B_r,\delta)$ for positive drift. For zero drift take all samples when $B_r\ge Cp$ and none otherwise. Exclude j zero when $r<u$ since that sample precedes the first removal.

On the remaining suffix the age of the latest assigned removal is $\ell=(o_r-F)\bmod K$. The feed age is $w=(o_r-a+jK)\bmod p$. If there has been no feed, the preceding extrapolated feed lies at $a-p\le0$ and predates the removal, preserving the comparison. The missing refill condition is exactly $w>\ell$. Equality includes a feed tied to removal. For $\ell\ge p-1$ the count vanishes. Otherwise let the suffix begin at h, have length n and put $v=(o_r-a+hK)\bmod p$, $g=K\bmod p$. With the floor sum of Bulk, count missing refills by

$$F(n,p,g,v+p-1-\ell)-F(n,p,g,v).$$

Indeed adding $p-1-\ell$ to a numerator raises its quotient by one exactly when its residue exceeds $\ell$. Multiplying this count by $\Delta$ completes the correction, including $C=1$ where the two relevant states are empty and full.

## Work bound

For N physical lanes, m enabled lanes and maximum digit width w, there are at most $m^2$ phase sums, two arrival sums per enabled lane and two additional floor sums per phase for missing refills. Each clipped sum has at most one interior weighted path, costing at most sixteen Euclidean floor sums per digit. With P the maximum of K and all feed periods, a bound in integer operations is $O((N+m^2)16w\log(2+16^w P))$, including the congruence and settlement work. Auxiliary storage uses $O(N)$ integer words. Time, count and charge arithmetic uses BigInt. Operand widths and their arithmetic costs grow with the horizon. The phase count depends on the lane count and stays fixed as the horizon grows.
