# Checking Mosaic proofs and relationships

Run the deterministic checks from the Mosaic directory after building the Cadence module.

```sh
make -C ../cadence native
node tests/proofs.js
```

The suite emits one JSON object. Each counter describes an assertion group. Every failing assertion stops the run.

| Field | Count | Meaning |
| --- | ---: | --- |
| cold | 1 | Cold checker run with a hand-written mixed program |
| mutations | 34 | Altered certificates rejected by both verification and compilation |
| rows | 10 | Two-digit transition and incoming action combinations |
| rowInputs | 2,560 | Payload vectors tested for row commutation |
| pairs | 256 | Add and XOR parameter pairs |
| peerInputs | 4,096 | Single-digit inputs tested across all pairs |
| commuting | 80 | Parameter pairs eligible for both deferred deliveries |
| ordered | 176 | Parameter pairs requiring ordered deliveries |
| forcedFailures | 358 | False accumulation claims rejected by a semantic check |
| replays | 523 | Complete terminal states and hits compared with direct execution |
| conePairs | 64 | Ordered pairs of singleton observations |
| independent | 28 | Pairs with disjoint ancestor sets |
| relationshipRejections | 56 | Overlaps, malformed arguments, stale claims, unauthorized reuse and mutation attempts |

## Cold verification

The suite imports the checker before importing the compiler. It supplies an explicit version 1 proof for two timed machines and one sorter. A divided pulse adds eight to a machine digit. The second machine feeds the sorter. A full sorter applies XOR eight to the same digit. The checker verifies a deferred first action and also accepts a conservative certificate with every delivery ordered. Removing the sorter input from the list of relevant peers invalidates the deferred action. The suite checks Node's module cache before and after this sequence to establish that the proposer stayed unloaded.

The public calls are `M.verify(source, proof)` and `M.compile(source, {proof})`. A caller can save `plan.proof()`, serialize it and submit it again. The checker binds the declaration, law for each node, clocks, capacities, transition rows, ordered links, destinations and evidence for each deferral. The suite changes these fields individually, drops entries, reorders them and forces invalid source or target kinds. It checks that subsequent mutations to the source, imported proof and exported proof leave the compiled plan intact.

## Deferral depends on the observation

For an incoming digit map $D$ and every possible transition $R$ of the receiver, the checker requires

$$
R(D(x))=D(R(x)).
$$

The full vector matters. For example, let $R(x,y)=(3x+4y+7,2x+5y+3)$ modulo 16 and let $D$ add eight to the first digit. Moving the addition across this transition offsets the outputs by $(24,16)$, which reduces to $(8,0)$. Changing the second row's first coefficient to three offsets the second output by eight and invalidates the move.

Two further positive cases exercise a restricted offset set and a noninvertible action. XOR three changes the low two bits and commutes with adding $4y+4$. A write of three commutes with $x\mapsto 3x+10$ since three is a fixed point. Both examples keep the other output independent of the edited digit. The suite enumerates all 256 vectors in each of ten cases and verifies the proposer's decision against the resulting truth value. The sensitive row is accessible by a jump even though the reset path loops elsewhere. Six false deferrals fail the row check.

Other inputs to the same digit must commute with the deferred action too. The suite enumerates all $a,b,x$ between zero and fifteen to compare addition by $a$ followed by XOR $b$ with the opposite order. Each of the 176 incompatible pairs yields two rejected claims, one per wire. Together with the six row failures these account for 358 semantic rejections.

The two sources fire selected pulses at ticks congruent to 2 modulo 4 and 3 modulo 9. The test computes the 83-tick answer with an independent tick loop, including simultaneous inputs in declaration order. It checks both wire counts, payload, deferred delivery count, a split after tick 37 and a first-pulse watch from that boundary. Direct execution also checks the full state and hit for the initial interval and watch. The accumulation certificate covers boundary observations. Inspection of an internal delivery sequence requires ordered evaluation.

## Local histories and tensor composition

A node's cone includes itself and every upstream node. The suite computes reachability by transitive closure on eight nodes, including a cycle, shared sources and shared destinations. Each singleton pair is checked against this independent reference. A common downstream receiver can coexist with disjoint ancestors. A common upstream source precludes this independence claim.

For a compiled plan, use the relationship interface as follows when the indicated cones are disjoint.

```js
const r=plan.relations;
const a=r.independent([2],[6]);
const b=r.independent([4],[6]);
const joint=r.tensor(a,b);
const saved=JSON.parse(JSON.stringify(joint));
const renewed=r.verify(saved);
console.log(r.unaffected(renewed,2,6));
```

Tensor combines left observations sharing the same right observations. It deduplicates and sorts indices and checks the union again. In the test graph the result has left set $\{2,4\}$, right set $\{6\}$, and ancestor sets $\{0,1,2,4\}$ and $\{5,6\}$. This proves local independence between the two sides. Nodes 2 and 4 themselves share ancestors.

The plan issues frozen relationship objects. Tensor and the edit query require an object issued by that plan. A serialized claim goes through `verify`, which recomputes the relationship and returns a fresh, locally issued certificate. Tests cover a copied object, a certificate from another compilation, changed graph connectivity, false ancestor lists and incompatible right sides. The history check edits two left nodes at tick 17 and confirms that node 6 at tick 147 agrees with full execution and reuses the existing local result.

These checks cover the listed finite domains, examples and certificate shapes. The relationship concerns node-local histories. Global totals, delivery traces and future edits outside the stated relation need their own checks.
