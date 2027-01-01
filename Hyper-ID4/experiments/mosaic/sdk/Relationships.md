# Relationships, observation and history

## One executable example

From this directory's parent, run `make native` and use Node.

```js
const M=require("./web/mosaic.js");
const source={
  nodes:[2,3,5,7].map(delay=>({
    kind:"machine",width:1,rows:[{delay,next:0,emit:true,matrix:[[1,1]]}]
  })),
  wires:[{from:0,event:"pulse",every:3,phase:1,to:1,action:{op:"add",digit:0,value:4}}]
};
const proof=JSON.parse(JSON.stringify(M.propose(source)));
const checked=M.verify(source,proof);
const p=M.compile(source,{proof:checked});
const r=p.relations;
const a=r.independent([0],[3]);
const b=r.independent([1,2],[3]);
const c=r.tensor(a,b);
console.log(checked.links[0].type,c.left,r.unaffected(c,1,3));
const snapshot=p.advance(p.initial(),10n);
console.log(snapshot.state.counts,snapshot.state.parts[1].x,snapshot.work.cuts);
const h=p.history();
h.edit(10n,1,{op:"set",digit:0,value:0});
console.log(h.observe(8n,12n,{node:0,event:"pulse"}).state.parts[1].x);
console.log(h.at(10n).parts[1].x);
```

The relationship is `Accumulate`. The joint witness covers left nodes 0, 1 and 2 and certifies the indicated edit as harmless to node 3. Pulses two and five qualify at ticks 4 and 10. The receiver has added three locally and eight from the wire. The endpoint has count 2, payload 11 and zero calendar cuts. The watch finds tick 10, including both deliveries to date. The external edit at that tick then changes 11 to 0 in the retained history.

## Public contract

Pass plain data records and dense arrays. A graph has 1 to 512 nodes and 0 to 4,096 wires. Indices start at zero. A node is a [timed machine](Machine.md) or a `{kind:"cell",config:{period,phase,lanes}}` Cadence sorter. Each of its 1 to 16 lanes supplies period, phase and capacity. Periods are positive integers through a billion, capacities 1 to 65,535. At positive ticks t a clock fires when t + phase is divisible by period. Phase defaults to zero and lies in [0, period).

Each wire specifies `{from,event,to,action,every,phase}`. The machine event is `pulse`. Machine wires select positive pulse ordinals n satisfying (n + phase) mod every = 0. Every defaults to one, with the same bounds as a period. Cell events are `shipped`, `blocked` and `full`, with every one and phase zero. Each marks all matching lanes. Full requires a lane to start below capacity and end the autonomous step at capacity. A full queue served and refilled on the same tick has no full edge.

| Receiver | Action | Meaning |
| --- | --- | --- |
| Cell | `{op:"feed",lane,value}` | Set one Boolean arrival gate. |
| Cell | `{op:"pack",value}` | Set the Boolean service gate. |
| Cell | `{op:"deliver",lane}` | Bypass the gate and deposit one, incrementing blocked on overflow. |
| Machine | `{op:"goto",value}` | Enter the indexed row at age zero. |
| Machine | `{op,digit,value}` | Apply `add` modulo 16, bitwise `xor` or `set` with a nibble constant. |

Use `p.initial()`, `p.edit(state,node,action)` and `p.advance(state,dt,watch)`. Edit returns a fresh state at unchanged time. Advance returns `{state,hit,work}`. Time and duration are nonnegative BigInts, with both endpoints strictly below 2^4096. State contains t, node parts, wire counts, calls and clocks. Calls and clocks count logical sorter guest routines and their ID4 instructions. Hardware work and machine rounds have separate accounting.

A query covers (start, end]. Each tick first updates all nodes autonomously. For each marked kind, each qualifying wire executes once regardless of the number of marked lanes. Commands run in wire order. Their effects can influence future ticks. They generate no marks during this delivery phase. A watch `{node,event}` stops at the first matching autonomous mark, independent of any divisor. Its `{t,node,event,lanes}` accompanies the state after all simultaneous commands. Machine lanes are empty. A miss returns null and the requested endpoint. The observation contract supports complete state at any requested boundary and these first events. It omits intermediate values within delivery.

## How a checked link becomes an execution rule

The [checker](../web/check.js) binds every field of the normalized program, each Sorter or Affine law and each link to its position. An Every clock and an action form a Deliver relationship. Accumulate wraps that delivery with a boundary observation contract plus CommutesWithSteps and CommutesWithInputs witnesses. The scheduler consumes the checked links. A conservative Deliver is always available. The checker accepts a serialized proof and independently verifies any asserted promotion. See the [mutation and exhaustive tests](ProofChecks.md).

Let D act by a table f on machine digit j. For a row output i, fix the incoming digit x at j and separate its contribution. The row has value a x + b modulo sixteen. All possible offsets b form the coset

$$
b_0 + g\mathbb Z \pmod {16},
\qquad g=\gcd(16, a_k\text{ for }k\ne j).
$$

Here b₀ is the row constant. Every offset difference is divisible by g. Bézout's identity represents every multiple of g as an integer combination of the other coefficients and sixteen. Reducing the multipliers modulo sixteen realizes the same residue with legal digits. With no other coefficients, g = 16.

For every row, output and such b, the checker tests all sixteen x for

$$
a f(x)+b \equiv
\begin{cases}
 f((a x+b)\bmod 16) & i=j,\\
 a x+b & i\ne j
\end{cases}
\pmod {16}.
$$

These coordinate identities prove commutation for every payload, even when several outputs share inputs. Digit commands preserve controller, age and events. The [proposer](../web/propose.js) constructs possible offsets by successive set addition. The checker uses the gcd characterization. For every other wire to this digit, including ordered ones, the checker also requires both orders to agree on all sixteen inputs. Different digits and controller jumps commute with D by disjoint effects. The complete peer list is bound to the witness. Discovery keeps an ordered delivery when this list exceeds 256 peers to bound certificate size.

In a finite run, move each proven delivery to the end by adjacent swaps. Every crossed transition or command satisfies one of these identities. Every mark, selector and jump still occurs at the original tick because payload values have no path to control. This includes feedback and self-wires. For machine sources with pulse total P, the number due from zero through P is

$$
R(P)=\left\lfloor (P+\mathrm{phase})/\mathrm{every}\right\rfloor .
$$

The count in the requested interval is the difference of the two ranks. Apply an addition using the count modulo sixteen, XOR using its parity, and set once for a positive count. At a watched stop the upper rank uses the actual stop. The same proof applies separately to every queried prefix.

## Calendar invariant

Each active source has at most one heap entry. From its materialized state, in the absence of a new incoming command, its forecast certifies silence for all relevant events strictly before the entry. An absent entry certifies silence through the deadline. Relevance includes the watch and all ordered outgoing links. Machine selection takes the least positive distance in pulse ordinals to any relevant trigger. A watch requires the very next pulse. A cell queries Cadence for each relevant event through the earliest candidate so far, retaining ties. Speculative probes can zero append-only diagnostic totals because future marks depend on changes and control state. A probe that exhausts its event budget can shorten the certified horizon, discarding later candidates and installing a silent boundary for renewed search.

At the least calendar time, all earlier commands have been accounted for by induction. Settle every tied source, freeze its marks and collect wire indices. Settle each target to that time before applying its first command. Process commands in ascending index order. Recompute forecasts for the popped sources and changed targets. All other forecasts remain valid since their local trajectories have received no new ordered input. This restores the invariant. At a stop, settle all remaining nodes to that same tick and apply the proved accumulations. The result agrees with [individual ticks](../web/literal.js) whenever both evaluations complete.

The default `local` mode uses both deferral and separate materialization times. `ordered` disables accumulation. `eager` also settles all nodes at each calendar cut. The default interaction budget is 100,000 cuts per call. Exhaustion raises an error. Direct comparison permits up to 100,000 requested node ticks and 50 million interpreted ID4 instructions.

## Composition and history

The ancestor cone of a set of nodes is its closure under incoming wires, including the original nodes. All state updates inside the cone depend solely on its previous state, clock, internal links and external edits to its members. Induction over ticks and the ordered delivery phase proves equality of these local histories whenever those inputs agree. In particular, an edit outside the cone leaves the local observation unchanged. Two cones may share downstream targets and still be disjoint.

`relations.independent(left,right)` issues a frozen Independent witness for disjoint cones. `tensor` takes two or more witnesses with the same right set, unions their left sets and verifies the result. Closure distributes over union, so disjointness from the right survives. `unaffected` tests whether a particular edit and observation belong to the certified sides. `verify` recalculates a detached claim and issues a locally bound witness. Only witnesses issued by that plan enter tensor and unaffected. Overlapping cones leave this sufficient test inconclusive.

A history stores the reset state plus a full snapshot at each `checkpoint(t)` or `edit(t,node,action)`, in nondecreasing time order. `occurrences()` reports each retained interval, change, settlement spans and guest charge. Each entry links to predecessors at distances 1, 2, 4 and so on. With m entries, finding the latest entry at or before t takes O(log(m + 1)) pointer operations. Reconstructing `at(t)` adds the cost of evaluating the remaining interval. `fork(t)` shares that retained prefix, including all entries at t. The fork's last timestamp is the last retained entry. A query beyond it advances without further edits.

`observe(a,b,watch)` starts after edits at a and replays interventions through b in order. A hit precedes external edits at the hit tick. A miss includes edits at b. `local(i,t)` projects onto the ancestor cone, preserving wire order, and walks past trailing edits outside that cone. It returns only node i. Global wire totals and guest charges can start at zero in this view because they cannot affect any update. Machine pulse totals remain in node state for divided clocks. The cache key includes node, retained entry identity and requested time, permitting reuse across forks with identical relevant prefixes. Public snapshots are copied on return.
