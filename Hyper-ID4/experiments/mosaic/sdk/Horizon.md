# Local sorter horizons

[The coordinator](../web/horizon.js) accepts one normalized Cadence cell configuration, its state without a clock, an absolute BigInt start and a BigInt duration. Offsets count ticks from the exclusive start. An interval of length H contains offsets 1 through H. Gates remain fixed until an edit or an incoming action. The caller cuts the interval at any such boundary and starts a new proof from the updated state.

* `discover(c,s,start,dt)` returns a plain record with `kind`, `span` and `edge`. The span is the inclusive length of the certified prefix, possibly zero.
* `check(c,s,start,dt,proof)` checks the type, guard, bounds, prefix and witnesses on the supplied configuration and snapshot. It returns the checked record or throws. It performs no search for a proposed endpoint.
* `coordinate(c,s,start,dt,event)` copies the input and returns `{cell,elapsed,hit,calls,clocks,work}`. The event defaults to null. Each non-null hit supplies the event name and all matching lanes in ascending index order. Its absolute time is start plus elapsed. Calls and clocks include the complete stopping tick.

| Kind | Edge | Meaning |
| --- | --- | --- |
| bulk, solo, rotation, sparse | end | The guard holds through the request. |
| rotation | shortage | The proposed lane first lacks stock at offset `at`. |
| sparse | conflict | Pulses `x` and `y` in lanes `lane` and `other` need the same service at `at`. Every earlier service has at most one claimant. |
| sparse | candidate | A close pair crosses a service boundary. The proof covers all services before `at`. The service at `at` needs separate evaluation. |
| fallback | unsupported | A closed lane holds parcels while packing is enabled. Cadence handles the request. |

For each interior edge the span is `at - 1n`. A proof concerns the guard for a fixed local evaluation. The actual watch can stop earlier. A valid proof may have several equivalent witnesses, including distinct pairs in a three-way conflict.

## Rotation expiry

Use [Cadence rotation](../../cadence/sdk/Rotation.md) with d the service period, b the next service, m the number of enabled lanes and K = md. Closed lanes are empty. For the lane at index u in cyclic order, set F = b + ud, q to initial stock, C to capacity and a + ip to its pulse progression. Let e be one when p > K, q = C and a < F, and zero otherwise.

The guard at visit j requires

$$
z+j(K-p)\ge 0,\qquad z=(q-e)p+F-a-1.
$$

If z is negative, the first visit fails. If z is nonnegative and p > K, the first failing index is $1+\lfloor z/(p-K)\rfloor$. For the remaining case every visit passes. Take the earliest failing offset among the lanes within the request.

The checker uses stock conservation. Let R(t) count arrivals strictly before t and let $I=\min(C,q+R(F))$. The first visit needs positive I. For $p\le K$ every interval from a successful removal inclusive to the next visit exclusive restores at least one parcel. For $p>K$ there is room for the at most one incoming parcel after a successful visit. The available stock at visit j is then $I+R(F+jK)-R(F)-j$, nonincreasing up to the first failure. Testing first and last visits proves the prefix. At a shortage the checker also requires the witness lane's next visit to occur at the stated offset with zero stock.

## Finding a shared service

For a sparse proof every enabled period exceeds d. There is at most one initial parcel and every closed lane is empty. With an initial parcel each enabled feed waits until at least b and the occupied lane waits strictly past b. The initial parcel therefore takes the first service. A pulse x is eligible for

$$
S(x)=b+d\left\lfloor\frac{x+d-b}{d}\right\rfloor.
$$

In particular $S(b)=b+d$. Each lane can contribute at most one pulse to a service. Check the first service separately by counting feeds strictly before b. Every later service t covers the integer interval $[t-d,t)$.

Consider two lanes A and B with arrivals $a+ip$ and $h+jr$. A shared service requires a gap below d. The [Cadence close-pair count](../../cadence/sdk/Sparse.md) can immediately prove separation through the last service by counting both streams through the preceding tick.

For the exact search choose A to minimize $M=d/\gcd(p,d)$. Split its ordinal i into the M classes modulo M. The service offsets in each class form a progression $t+kL$ with $L=Mp$, since d divides L. Skip the separately checked service b. The age of B's last pulse at the tick before service is

$$
(v+kL)\bmod r,\qquad v=(t-1-h)\bmod r.
$$

The extrapolated pulse before the start lies at a nonpositive offset and misses every later service interval. An age below d identifies a shared slot. With $F(n,r,L,v)=\sum_{k=0}^{n-1}\lfloor(v+kL)/r\rfloor$ the number of such ages is

$$
n+F(n,r,L,v)-F(n,r,L,v+r-d).
$$

Adding r minus d increases the quotient exactly when the age reaches d. Search at most one residue period $r/\gcd(r,L)$ or the number of services in this class through the requested stop, whichever is smaller. Binary search for the first positive count. Take the earliest witness across classes and pairs.

The checker counts B's pulses in every proposed service interval by subtracting two strict ranks. For n covered terms of a class with first service t after b, it requires

$$
F(n,r,L,t-1+r-h)-F(n,r,L,t-d-1+r-h)=0.
$$

Each summand is nonnegative, so equality certifies every service in the class. The checker also tests both witness pulses for membership in their lanes and computes their eligible services using service ranks. Both discovery and checking use Cadence's Euclidean floor sum.

### Bounded search

At most 64 classes per pair enter the exact residue search. For larger M the selector finds the earliest close pair by binary search on the finite close-pair count. Its later pulse is at most $pr+d$ if a pair exists. A pair with later offset above that bound has both pulses above pr and subtracting pr preserves both pulse phases and their gap. With no earlier close pair, all services strictly before the later pulse's eligible service are clear. Equal service ordinals give an exact conflict. Distinct ordinals give a candidate. The checker requires absence of earlier close pairs for this witness and verifies every large-M pair across the completed prefix with the close-pair count. The cost of these searches depends on bounded phase counts, period sizes, lane count and operand widths. No search enumerates all service ticks in the request.

For services at 10, 20 and so on, pulses 9 and 11 use distinct services. Streams $9+101i$ and $11+103i$ first compete at 120 via pulses 110 and 114. Streams $8+101i$ and $9+103i$ first compete at 10. The resulting prefix lengths are 119 and 9.

## Settlement and composition

On a certified sparse prefix each completed service sees at most one parcel. Induction assigns each arrival to its strictly later service. The unfinished final slot may contain several lanes. Each feed still sees its own queue empty because its period exceeds d and the initial parcel satisfies the guard. Every enabled pulse is admitted. It raises full precisely for capacity one.

For each lane, count shipments H from the initial parcel if served plus the arrivals strictly before the final service. The final stock is initial stock plus arrivals minus H. The cursor follows the last actual shipment. For D services, A arrivals, T ties and digit summary price R, the lane pays

$$
(D-H+A-T)R(0)+(H+A)R(1).
$$

There are H occupied service pre-states, A occupied feed post-states and A minus T additional empty pre-states. A lane's own shipment and arrival are separated. [Common Cadence settlement](../../cadence/sdk/Bulk.md) supplies the other prices, disabled raw pulses, idle count and bus. A watch shortens the prefix before the totals are evaluated. The other analytical kinds use frozen Cadence settlement directly.

At a local boundary the coordinator executes up to one physical rotation of service time in Cadence, then recomputes the guards. This advances even if the prefix length is zero. After 32 attempts Cadence handles the remainder. Each piece starts from the exact preceding endpoint, so addition gives the complete logical work. A hit terminates the chain immediately after that tick. The input copy isolates rejected queries. Clock and counter values must fit 4,096 bits and combined native blocks must stay within two million. A failed limit raises a range error. The diagnostics count executed positive prefixes, encountered conflicts and candidates, Cadence calls under `fallbacks`, and the combined Cadence work fields.

Run `node tests/horizon.js` from Mosaic after building Cadence and Foundry. The tests independently step guard boundaries, corrupt proof fields, split intervals, edit gates, compare literal guest calls and clocks, and test a 4,001-bit periodic request. A separate example with two long irregular periods reaches the first contested service at 2,499,999,975,000,010. It checks the prefix through the preceding tick with zero native blocks, then compares the next 35 ticks with literal execution.
