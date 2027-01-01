# Prism SDK

Use Node 24 from this directory. The public entry point is [web/prism.js](web/prism.js). The examples and experiments run directly from a checkout. Install no packages.

## Query by clock or by loop return

```js
const {compile}=require("./web/prism.js");
const {build}=require("./tests/scale.js");
const {devices,wires,start,cycle}=build();
const p=compile(devices,wires,"prism");
const s=[start];
const a=p.measureBig(s,cycle);
const b=p.runBig(s,a.elapsed-1n);
console.log(a.elapsed,a.work.rows,a.work.periods);
console.log(b.work.rounds,b.work.partial,b.states[0].pc);
console.log(p.certificate(s).components.length,p.info().retained);
```

The [example generator](tests/scale.js) is test code. The compiler accepts the same board records as [Relay](../relay/API.md). The first answer spans 523336002111816323454 clocks. The second stops one tick before the final trampoline returns to entry. Both use eight component histories with a total of 1,854 rows. Create a new plan when the ROM, watches, public mask or wires change. Each call accepts the actual starting state. Plans can serve callers that edit that state between requests.

## Records

Pass an array of devices and an array of wires. Each device has a rom array of 1 to 256 bytes padded with zeros, a watches array of at most 64 predicates and a publish BigInt bit mask. Each watch can include op, pc, regs and flags as mask-value pairs, and ram as an array of digit-mask-value triples. All selected fields must match. Each wire has source and target device indices, a nonzero BigInt trigger mask, a field (reg, pc, flags or ram), a nibble index, an output RAM digit called digit, signed byte scale and bias, and mode set, xor or add. A matching wire applies the low nibble of source times scale plus bias once per tick. Snapshot before deliveries and commit in mode order with the input order breaking ties.

A state array contains one record per device. Its pc is a byte, regs packs four nibbles with R0 low, flags packs Z,C,N,V from low to high, and ram is an array of sixteen nibbles. Arguments are copied. All state fields are ordinary integers.

| Method | Request |
| --- | --- |
| run(states,n) | Up to 2^48 guest clocks |
| measure(states,n) | Up to 2^40 returns to entry phase |
| runBig(states,n) | Nonnegative BigInt clocks |
| measureBig(states,n) | Nonnegative BigInt returns |
| certificate(states) | Build or inspect a specialization and return a detached structural description |
| info() | Inspect requests, builds, resident banks and most recent profile accounting |

An entry phase matches the incoming PC masked by the phase field in the certificate. A public event ends execution immediately after that tick's deliveries. The reply contains states, elapsed, counts in input wire order, hits as BigInt masks per device, and work. Clock, return and delivery totals use the request's numeric type. Counts include the last public tick. Use run for external deadlines. An intermediate intervention requires its own query ending at the intervention.

## Selection

The third argument selects a policy. Use prism to require the new engine and catch Refusal for unsupported plans. The compiled policy tries Prism before delegating to Relay auto. The default auto policy uses the earlier ordinary scalar chooser and tries Prism for compiled requests, including wide requests. Its estimates were developed on earlier engines and can misprice this compiler. The steward and scalar policies go directly to Relay. A delegated query can also refuse under the inherited limits. Check work.mode on every request and work.prismRefusal on delegation. Earlier engines have their own diagnostics and return limits.

The fourth argument accepts boolean erase, symmetry and split, all enabled by default. Disabling one gives a controlled comparison. The uses hint is an ordinary nonnegative safe integer. The positive row limits limit and slots default to 4096 per component path and 16384 per bank, respectively. They can be reduced. A bank further limits retained rows to floor(1048576 divided by the number of reward coordinates). Two banks use FIFO replacement by starting PC and high twelve register bits. Each bank evicts least recently used profiles. Row counts describe logical entries. Memory includes diagram storage, arrays, maps and temporary profiles.

## Inspection

The certificate lists entry, upper, phase, clock min and max, diagram nodes, symbolic instruction visits, cyclic control flow, erased and passive bit lists, reconstruction delay, rank, coupled basis row count and components. RAM uses bits 0 through 63, R0 uses 64 through 67 and flags use 68 through 71. Each component lists bits, global BigInt basis masks with pivot and image, local rank, coupled count, reward indices and whether it can signal a public stop. Rewards start with clocks and PC displacement, followed by one per wire. Basis counts depend on elimination order. These diagnostics support inspection and replay. The proof relies on the actual decision diagram identities.

For work.mode equal to prism, steps counts directly interpreted ticks, folded counts clocks covered by the summaries, rounds counts completed returns and partial counts clocks since the last return. Their units obey steps + folded = elapsed. A final public tick may itself complete a return. The suffix field counts symbolic reconstruction returns, probes counts exact cost evaluations during clock inversion, and periods gives discovered quotient periods. The rows field counts reachable local entries used. The built field counts newly constructed entries, reused counts component cache hits, retained and profiles describe the resident bank, and evicted counts removals on this request. Blocked requests and specialization costs are outside these counts.

## Compilation limits

One device, at most 512 wires, all paths returning within 256 instructions, restoration of R1 through R3 on every complete path. Symbolic processing is capped at 4096 instruction visits, 131072 diagram nodes and six million charged operations. The complete relation must satisfy the checks for all dynamic assignments at that specialization, including execution continued through a public tick. Some otherwise useful paths can fail that conservative test. Compilation and profile construction are lazy. Long BigInt arguments increase arithmetic cost. Local periods and diagram size can grow exponentially. See the [proof](Proof.md) and [tests](tests/).
