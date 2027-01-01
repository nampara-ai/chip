# Continuity SDK

[Compiler](web/continuity.js) · [Board and state format](../prism/API.md) · [Execution proof](Proof.md) · [Tests](tests/)

Use Node 24 from this directory. The JavaScript implementation has no package dependencies. Build the optional Linux native worker with `make native` for the complete catalog. It uses GCC, the chip's v3.8 exact compiler and dynamic loading. A missing worker, an unsupported state or exceeding a resource limit can produce a Refusal.

## Pause and resume

```js
const {compile}=require("./web/continuity.js");
const devices=[{rom:[176,17,192,253],watches:[],publish:0n}];
const reset=[{pc:0,regs:16,flags:0,ram:Array(16).fill(0)}];
const plan=compile(devices,[]);
const deadline=(1n<<80n)+1n;
const prefix=plan.run(reset,3);
const next=compile(devices,[]).runBig(prefix.states,deadline-3n);
const whole=plan.runBig(reset,deadline);
require("node:assert/strict").deepEqual(whole.states,next.states);
console.log(whole.status,whole.elapsed,whole.work.mode);
```

Pass a state per device with an 8-bit pc, 16-bit regs, four-bit flags and sixteen RAM nibbles in ascending order. R0 occupies the low register nibble. ROMs contain 1 through 256 bytes. Watches and wires follow the [Prism record format](../prism/API.md). Recompile after changing the board. Between queries the caller may edit architectural state or serialize and restore it to a fresh plan. Stop before an external intervention, then supply the edited state. Handle a published event before advancing further.

| Method | Request or result |
| --- | --- |
| run(states, clocks) | Number, 0 through 2^48 ticks |
| runBig(states, clocks) | Nonnegative BigInt ticks |
| measure(states, returns) | Number, 0 through 2^40 returns to the incoming masked PC |
| measureBig(states, returns) | Nonnegative BigInt returns to that phase |
| certificate(states) | Detached symbolic specialization, including unconditional publication flag halt and per-component completeness |
| info() | Request, specialization, current bank and live profile diagnostics |

A successful call supplies complete, status, elapsed, states, counts, hits and work. Status is deadline on completion or published on the first public tick, including simultaneous deliveries. Counts follow wire order. Hit masks are BigInt. Time and delivery counts use the request numeric type. A zero budget leaves state unchanged. A requested return can be impossible. A Number request whose elapsed, delivery or work counts would exceed the safe integer range raises Refusal. For very long returns use measureBig even when the requested count fits in a Number. Catch the exported Refusal for unsupported execution. Invalid arguments or violated internal invariants raise errors. The certificate method can refuse independently of other execution modes.

## Policies and costs

The signature is `compile(devices, wires, policy, options)`. Policy defaults to auto. Auto uses the inherited short-query selector, then tries eligible exact engines. Compiled bypasses the short-query choice. The policy names are lowercase strings. The prism policy requires a symbolic return specialization. The segments policy requires a clock request on one device with zero wires and no public mask. Scalar requests direct execution within ordinary horizons. Other policy names go to [Relay](../relay/API.md). The native worker runs synchronously from Node on eligible quiet clock requests after earlier routes decline. Its timeout is 120 seconds per invocation. An automatic query may spend time on multiple unsuccessful attempts.

Boolean options erase, split, symmetry and native default to true. Setting complete to true demands complete XOR translation discovery within the symbolic solver's scope and budget with symmetry on. False selects single and paired candidates. Omitting it enables bounded discovery with fallback. With policy auto a failed symbolic proof can route elsewhere. Use prism to require that solver. The positive integer limits for limit, slots and anchors default to their maxima of 4,096 rows per profile, 16,384 rows per specialization and six new search candidates respectively. The uses hint is a nonnegative safe integer, with zero the default. The selector can misestimate costs.

On one device, work.steps + work.folded equals elapsed. Direct and ordinary compiled work occupy steps. Folded clocks come from summaries. These fields account for the accepted trajectory. Setup, unsuccessful probes, validation, cache maintenance and solver costs also consume host time. Multiple devices have work.deviceTicks equal to elapsed times device count. Backends can charge additional work or separately count compiled ticks. The single-device sum has a different scope.

Mode bridge reports prefix ticks, the chosen entry and the method of the nested tail. Mode orbit uses a full-state repeat. Mode segments reports rule applications in reused, resident entries and the longest applied span in largest. Mode native gives prefix origin, witnessed period for wide reduction, residual ticks, probe calls and direct scan counts. Mode prism reports components, rows, rank and cache use. Rounds and partial are both null when the original return history is unavailable. A bridge preserves the requested clock and can change the local phase. Return-count requests keep their own phase. Timing and memory costs depend on ROM structure, state, prior use and host.
