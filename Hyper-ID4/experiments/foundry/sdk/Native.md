# Native clock queries

## API

Run `make native` from the Foundry directory with Node 24, GCC and Linux. This builds the in-process Node module under `Hyper-ID4/build/foundry`. It uses the installed Node-API header if visible and a minimal set of C declarations otherwise. The executable must export the referenced Node-API functions. Rebuild on the target CPU. No npm package is required.

```js
const F=require("./web/foundry.js");
const a=F.build({entry:252,controls:[10,3],body:[
  ["xor",10,3],["bias",10,5],["add",3,10],
  ["below",3,6,["add",1,9]],["sub",9,1],["bias",1,2]
]});
const plan=F.infer(a.devices,[],a.start);
const end=plan.runBig(a.start,10n**30n);
const count=plan.measureBig(a.start,end.work.rounds);
const rest=plan.runBig(count.states,end.work.partial);
require("node:assert/strict").deepEqual(rest.states,end.states);
console.log(end.work,plan.info());
```

`build(source,observation)` produces ROMs, reset state and a version two candidate. The [language and proof rules](Discovery.md) specify every operation. `compile(devices,wires,claim,options)` checks the candidate before creating the C image. A version one candidate uses Chronicle's frozen verifier. `infer(devices,wires,start,options)` discovers a candidate from the executable and entry guard and checks it again. A missing candidate selects Chronicle's existing selector. An incorrect supplied claim throws. Use the result's work mode to tell which engine answered.

The four entry points take an array of states and a nonnegative budget. A guarded query uses a single state. Its PC, packed register word and flags must agree with the guard. Any sixteen RAM digits are legal. The caller retains ownership of the input.

| Method | Unit | Maximum input |
| --- | --- | --- |
| run | Guest instructions | 2^48 as a Number |
| measure | Positive returns to the starting PC | 2^40 as a Number |
| runBig | Guest instructions | 2^4096 minus one as a BigInt |
| measureBig | Positive returns | 2^4096 minus one as a BigInt |

These limits apply to Foundry plans. A delegated query inherits the earlier engine's limits and refusal behavior. A clock query from an interior PC can execute up to 256 trial instructions to regain the guard. Any publication during the trial or a missing guard sends the original query to the fallback. The trial never publishes to an external observer. The bridge is included in successful guest accounting. A return query from another entry delegates immediately because its definition of a return depends on the requested PC.

`elapsed`, `work.steps`, `work.folded`, `work.prefix`, `work.rounds` and `work.partial` have the budget's numeric type. Rounds and partial are null after a bridge. Steps include the bridge and the final exact instruction replay. Folded is the duration of complete, mathematically applied transitions. A publication exactly at return increments the round count and leaves zero partial. Its last return was replayed. The result includes `states`, an empty wire count array, one BigInt hit mask and status `published` or `deadline`. A hit takes priority on a tie.

The mode `native-law` means the checked mathematical C engine. `work.lead`, `period` and `lap` describe the transient return count, recurrent return count and recurrent clock duration. These describe controller behavior. The payload can take many laps to recur. `built` counts newly materialized matrices including copies, `applications` counts matrix-vector operations and `probes` counts prefix comparisons. `levels` counts retained binary powers at that bank.

`profiles` controls LRU capacity from one through eight, default four. `powerBits` limits the bit length of the number of whole laps from the requested phase, default 4096. Over-budget queries raise a refusal. `info()` reports accepted queries, guard trials, evictions, check and initialization nanoseconds, image size and C allocation sizes after the last successful query. The latter excludes allocator metadata, Node objects, the JavaScript certificate, compiler and fallback. It is separate from process RSS. `certificate()` returns a deep copy. Treat the JS interface as the public API. The internal packet loader checks representation constraints and trusts the symbolic checker for semantics.

## Derivation

Fix a verified guard. For controller q the checker supplies a successor, a positive integer duration, the first possible publication within the return and a matrix M(q) over integers modulo sixteen. Augment the payload vector with a final one and pad unused coordinates with zeros. The last homogeneous row preserves one. A product of these matrices acts in chronological order with later factors on the left. Induction on returns gives the exact payload after any finite path. A byte accumulator can drop multiples of 256 during a product since each dropped multiple is divisible by sixteen. Every elementary product and promoted addition fits a C int.

Walk the controller graph until its first repeated vertex. For k control digits there are at most 16^k distinct vertices. Let h be the transient length, l the cycle length, P(i) the sum of the first i positive costs and D the cycle cost. P is strictly increasing. All prefixes fit in 65,536. Before h the largest affordable prefix is unique. For a clock budget t at least P(h), compute

$$u=\lfloor(t-P(h))/D\rfloor,\qquad v=(t-P(h))\bmod D.$$

Take the largest j in the cycle with P(h+j) minus P(h) at most v. The completed count is h + ul + j. The residual is v minus that prefix difference. It lies between zero and the cost of the next row exclusive. For a return budget use division by l and the same prefix differences to recover elapsed clocks. Multiplying the prefix, the binary powers selected by u and the last j updates gives the exact vector. The controller comes directly from the graph at the same position. The guard recovers all scratch state. Execute the remaining literal ID4 instructions using the original ROM to obtain the requested PC, flags, registers and RAM.

The first reported publication lies on the path through the transient and first cycle, or there is none. A later lap reproduces exactly the same watch decisions because the proof covered every payload. Stop at the first hit whenever its absolute tick fits or its row is requested in return mode. Fold the earlier rows and replay that row through the hit inclusive. The checker already computed the complete simultaneous mask using the ID4 post-instruction observation convention. The C loop relies on that mask. The tests compare it against direct observers.

### Sharing across phases

A silent recurrent bank can serve any starting vertex on its cycle. Suppose the start is d steps after its stored cycle origin. For d positive the path back to the origin consists of the final l minus d edges of the stored lap. Construct suffix products once by walking backward and multiplying each earlier edge on the right. Charge the exact difference of prefixes. If the budget ends earlier, apply just those individual edges in order. Otherwise apply the suffix, complete laps at the original origin, then the affordable prefix. The origin phase uses zero alignment cost. This decomposition is a partition of the original ordered edge list. It works for singular matrices, constant assignments and information loss. The implementation performs no inverse operation. It shares across phases only on paths with no publications.

For the power limit, aligned whole laps can be one fewer than whole laps measured at the requested phase. This happens precisely when a positive alignment was completed and the final index is at or past the starting index. Incrementing an all-ones exponent at the configured width would overflow. The kernel checks that case before changing the LRU. Tests compare a warm and fresh phase, including refusal boundaries and a non-invertible payload.

### Resource bound and trust

The kernel accepts up to 128 little-endian input words of 32 bits. A return can cost at most 256 clocks, so 129 output words suffice. The only long operations on the budget are subtraction of a bounded prefix, division by a positive integer no larger than 65,536 and multiplication by such an integer plus a bounded prefix. Each intermediate of long division and multiplication fits in 64 bits. The subtraction runs only after establishing the minuend covers the prefix. The physical input packet is copied locally on entry.

Each profile stores up to 256 forward matrices, 256 optional suffix matrices and 4096 power matrices of 256 bytes each. There are at most eight profiles. The private closure owns a copied plan and the Node finalizer releases its storage. Large numbers of live plans multiply this budget. Cold work includes symbolic path construction, finite graph discovery, prefix construction and repeated squaring. A warm long query takes a logarithmic clock search and matrix-vector products proportional to the number of set bits, with at most 256 literal instructions for the terminal row.

This argument assumes correct checker and implementation semantics, immutable ROM and observation configuration, and a closed digital trajectory between queries. The proof is written mathematics. Differential tests, compiled mutants and sanitizer executions supply separate implementation evidence. External observations, electrical timing, access traces and persistent device interactions require their own contracts.
