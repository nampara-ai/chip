# Portable compiler and simulator API

[Source](web/compiler.js) · [Station model](web/model.js) · [Proof](Proof.md) · [C API](native/README.md)

Use a current JavaScript runtime with BigInt and a monotonic performance clock. Load compiler.js first in a classic browser script, or use CommonJS from Node. The browser exposes the ID4 lexical binding. The simulator also loads model.js to define Railway.

## Minimal network

This example sends the low register after each store at address zero in the first processor's data RAM. Publishing bit zero makes the store observable even when the delivery coincides with the deadline. The result contains elapsed time two, a count of one and the value seven in the second device's RAM digit three.

```js
const {compile}=require("./web/compiler.js");
const devices=[
  {rom:[0x97,0xc0],watches:[{op:[255,0xc0]}],publish:1n},
  {rom:[0],watches:[],publish:0n}
];
const wires=[
  {source:0,target:1,trigger:1n,field:"reg",index:0,digit:3,scale:1,bias:0,mode:"set"}
];
const states=devices.map(()=>({pc:0,regs:0,flags:0,ram:Array(16).fill(0)}));
const plan=compile(devices,wires,"auto");
const result=plan.run(states,2);
console.log(result.elapsed,result.counts[0],result.states[1].ram[3]);
```

## Descriptors

The inputs are ordinary dense arrays of values. Use integer numbers for all indices, masks of machine fields, bytes, flags, digits and limits. Use BigInt for sets of watch bits. Invalid required values throw. A plan compiles a snapshot. Create a fresh plan for changed devices, ROMs, publication or wiring. Call sequentially. Reusing a plan preserves its scheduler history.

| Argument | Contract |
| --- | --- |
| devices | One through 65,536 devices. Each has rom, watches and publish. Practical size depends on host memory. |
| rom | One through 256 bytes. Remaining addresses contain zero. |
| watches | Zero through 64 predicates. Bit j belongs to index j. Empty predicate matches every fetched instruction. |
| publish | Unsigned 64-bit BigInt selecting public watch bits. |
| wires | Zero through 1,048,576 descriptors. Declaration order breaks assignment ties. |
| policy | Optional string auto, dense or sparse. Default auto. |

Each predicate can supply op, pc, regs and flags, each an array containing mask then value. The predicate requires equality on the selected bits. Widths are eight, eight, sixteen and four bits respectively. The opcode belongs to the instruction just executed. All other fields use its output before delivery. A ram field holds up to 256 triples of digit index, nibble mask and nibble value. All conditions must hold, including repeated conditions on one digit.

Each wire has integer source and target device indices, a nonzero unsigned 64-bit BigInt trigger, a source field and index, a destination RAM digit, signed byte scale and bias, and a mode. Use field ram for index zero through fifteen, reg for zero through three, pc for low or high nibble at zero or one, or flags at index zero. The destination digit is zero through fifteen. Choose set, xor or add. Payload arithmetic is modulo sixteen. Every firing is counted even when it changes no value.

## Running a plan

Supply one state per device to plan.run(states, limit). A state contains pc, regs, flags and ram. The register word holds R0 in its lowest four bits through R3 in the highest four. Flags are zero, carry, sign and overflow in bits zero through three. RAM is an array of sixteen nibbles. Output states are independent copies. Pass the returned states into the next call after handling observations or host edits. The nonnegative integer limit is at most the smaller of 2 raised to 48 and the floor of Number.MAX_SAFE_INTEGER divided by twice the number of devices. Large requests may be slow. Bound a synchronous call by the latency the application can tolerate.

| Output | Meaning |
| --- | --- |
| states | Ordered final states after simultaneous delivery |
| elapsed | Shared clocks through the first public stop or the limit |
| hits | One filtered BigInt per device, including every simultaneous public match |
| counts | Committed firings per original wire, including zeros |
| work.steps | Individual instruction evaluations including abandoned work |
| work.folded | Committed processor clocks covered by exact repetitions |
| work.replays | Number of overshooting groups restored and rerun |
| work.groups | Number of private components |
| work.mode | Last selected strategy, or the initial choice for a zero budget |
| work.switches | Changes of strategy including the transition from the previous request |

plan.info() describes the number of groups, retained wires, total site candidates, live observation masks, estimated public spacing, and dense and sparse cost and attempt history. Spacing starts at infinity. The price estimate uses milliseconds per shared clock. A changing price can alter strategy and work totals. State, hits, committed counts and elapsed time remain identical for the same request.

## Running the application

Create a Railway with optional policy. The default is auto. The method read() returns beat, end, visibility, last work, moves and an array of station records. Work adds clocks per processor, public stop count in events and the total number of signaling devices in signals. A single forward beat supplies moves for animation. Long jumps return aggregate transfers via the cumulative sent count on each station. The order is Pine Ridge, West Fork, Stone Mill, Orchard, Hillcrest, East Fork, East Quay and Harbor.

Use advance(n) for one through 100,000 beats within the ten-million-beat limit. Use seek(t) for a beat within recorded history. Use edit(i, action) with exactly one field. open accepts a Boolean, dwell an integer from one through twelve, delta a single train added or removed with positive or negative one, and next a valid destination index. West Fork and East Fork can both select Stone Mill or East Quay. observe(value) accepts quiet, switches or all. Edits and observation changes consume entries in the 4,096-operation log.

dump() returns JSON text. load(text) validates and reconstructs a fresh history, then replaces the current session. reset() restores the initial layout. The model keeps up to 512 derived checkpoints for seeking. Replayable files contain the versioned history, position, horizon and an accidental-corruption checksum. The snapshot omits scheduler timing history and animation position.
