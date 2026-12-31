# Context SDK

[Handoff and cost proof](Proof.md) · [Rank proof](rank/Proof.md) · [Selector revision](adaptive/Proof.md) · [Feedback interface](../feedback/API.md) · [Lab](app/Context.html)

## Run a program

Use Node 24. From this directory run the following JavaScript. The low digit adds R1. Carry advances the high digit by R2 and copies the result back into the low digit. The small example has three handoff vectors. Set R1 to one for a single continuing input.

```js
const {compile}=require("./web/context.js");
const rom=[0xb0,0x11,0xc0,0xe2,0xfc,0xb1,0x12,0xc1,0xc0,0xfb];
const p=compile([{rom,watches:[],publish:0n}],[],"auto",{uses:8});
for(const k of [3,1]){
  const s=[{pc:0,regs:0x100+16*k,flags:0,ram:Array(16).fill(0)}];
  const c=p.certificate(s);
  const q=p.runBig(s,10n**100n+3n);
  console.log(c.method,c.peak,q.states[0].pc,q.work.partial);
}
```

The first line reports context and three vectors. The second reports rank and one. Use `require("./adaptive/engine.js")` for the separately frozen interpolating selector. Both engines expose the same API. For an offline browser load scripts as shown by [app/build.js](app/build.js). The global Context exposes the original selector. The lab calls the second copy Alternative.

## Construction and input

`compile(devices,wires,policy,options)` takes ordinary dense arrays with stable fields. Each device contains one to 256 ROM bytes, an array of at most 64 watches and a BigInt public mask. Each watch can include op, pc, flags or regs as mask/value pairs, and ram as an array of digit/mask/value triples. Watches test the opcode and post-instruction state before delivery. Each wire contains source and target device numbers, a nonzero BigInt trigger mask, mode (set, xor, add), field (reg, flags, ram, pc), source index, destination digit, signed-byte scale and bias. The payload is the affine combination of source and bias reduced to a nibble. A wire fires once per tick when any enabled bit matches. The last SET in descriptor order wins. All XORs then all additions apply. A public match stops after delivery even at the deadline.

A state array contains one record per device. Use an eight-bit pc, a sixteen-bit regs packing R0 to R3 low to high, four flags in Z, C, N, V order and sixteen numeric nibbles in ram. Treat a returned state as the starting point of a fresh request to resume. Every call starts from the state supplied. A plan snapshots its board. Compile again after changing ROMs, watches or wiring. Tables cache two keys of full PC and R1 through R3, including declined proofs. Changing any RAM value or scratch field is safe. A new key can trigger compilation. Obtaining proof data also warms the table cache.

## Choosing the path

| Policy | Behavior |
| --- | --- |
| auto | Default. Prices a scalar request against construction and expected reuse. options.uses is the nonnegative safe integer expected total ordinary call count, zero for unknown. |
| compiled | Attempts direct rank, then context, then earlier engines. |
| context | Forces multistate first-passage words, including one-state cases. Throws Refusal if proof fails. |
| rank | Forces the direct decoder. Requires a unique continuing input and full marker reachability in each nonterminal table. Throws Refusal if proof fails. |
| dense | Scalar control for ordinary single-device requests within board limits. |
| feedback | Direct access to the previous compiler. Other earlier policies follow the parent API. |

The two new exact paths support one device with up to 512 wires. Additional boards use the original fallback, subject to the parent limits. Exact clocks require at most 256 instructions per certified return. Each stage owns a single distinct RAM digit, with at most 32 incoming vectors, 4,096 total rows and 524,288 row-wire pairs. The compiler may decline other mathematically tractable programs. Requesting a proof on an unsupported board throws. Use the forced methods when testing eligibility. A short auto call may legitimately avoid building a proof.

## Requests

| Method | Budget and result |
| --- | --- |
| run(states,t) | Safe integer clocks through 2^48, subject to aggregate parent limits. |
| measure(states,n) | Integer first returns through 2^40. A return is to the original PC residue, with full PC displacement retained. A 256-tick failed return or a public event may truncate an ordinary measurement. |
| runBig, measureBig | Nonnegative BigInt. Requires an eligible certificate. Unbounded precision has real host costs. |
| certificate(states) | Snapshot of local proof rows, or the parent's certificate on delegation. |
| bounds(states) | Clock envelope, first public return and summary statistics. |
| orbit(states) | Earliest repeating boundary, minimum return period and per-period counts for quiet programs. For a publishing trajectory returns its first public round. |
| rankInfo(states) | Direct marker digits, head length and cost, lap length and cost, first public round. Requires rank. |
| info() | Table builds, reuse, last specialization, allocated words and most recent decision. |

Every query returns states, elapsed, ordered counts, public hits and work. State fields stay numeric. Masks stay BigInt. Wide elapsed, counts and horizon-sized work fields are BigInts. Convert before serializing JSON. The new method reports work.mode = context, and work.method = rank or context. Steps plus folded clocks equal elapsed on these paths. Partial clocks include all clocks since the last completed return. Inspected counts weights for rank and nodes for context. Comparisons and lookups report local searches for rank. Neither uses a whole-horizon cost probe. Folded time is guest time. Setup, lookup construction and host arithmetic are outside this count.

For automatic calls work.selection includes the route, reason, call number and cache status. A ready bank can contain a recorded refusal. Where applicable it includes setup price, marginal, roundPrice, prior credit, rent and horizon. A cold public preview that ends the query counts as scalar execution. A discarded preview is separately recorded as probeSteps. Wide calls bypass price prediction. Fallback reports its own mode and may use a different work schema.

## Reading a certificate

For method context or rank, stage i gives the incoming vectors in contexts, the owner at digits[0], a representative pc and flattened rows. Use index 16c + u for vector c and input digit u. An unknown digit is −1. Output out carries all earlier cells and the owner's successor next. A continuing row has more true and a context index into the next stage. Terminal rows have context −1. Fields cost, delta, reg, keep, flags, counts and hit are explained in the [row lemma](Proof.md). A row summarizes the full hypothetical segment even across a public tick. The query engine enforces actual observation.

Bounds use exact extrema of degree × clocks minus rate × returns at complete boundaries of the continuing trajectory. Width is the ceiling of the range divided by rate. A formal head may end mid-round. Both diagnostics use the word grammar, even on rank boards. The rank decoder uses its own marker convention. Compare mean costs and final states across representations. The chosen head lengths can differ.
