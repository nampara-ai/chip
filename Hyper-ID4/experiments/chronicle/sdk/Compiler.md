# Chronicle compiler and SDK

Use Node 24 in `Hyper-ID4/experiments/chronicle`. The JavaScript modules have no third-party dependencies. [Checks and scope](Proof.md) · [Price selection](Selection.md) · [Clocks and wires](Fabric.md) · [Parcel sorter](Factory.md)

## First program

```js
const C=require("./web/chronicle.js");
const a=C.build({
  control:11,step:3,entry:247,
  body:[
    ["copy",4,0],
    ["add",0,2],
    ["below",5,["sub",2,4]],
    ["unless",0,["bias",1,3]],
    ["repeat",2,[["add",3,1],["sub",1,2]]]
  ]
});
const plan=C.compile(a.devices,a.wires,a.proof,{native:false});
const tick=10n**24n;
const answer=plan.runBig(a.start,tick);
const before=plan.runBig(a.start,tick-1n);
const assert=require("node:assert/strict");
assert.deepEqual(plan.runBig(before.states,1n).states,answer.states);
console.log(answer.states,plan.describe(a.start),plan.info());
```

`build` returns an ordinary single-device ID4 board and starting state together with a detached proof claim. Save the proof as JSON. The devices contain BigInt publication masks, which require a serializer that retains the integer type. Set a starting payload by editing `a.start[0].ram`. Generating a new ROM, wires, watches or publication mask requires a new plan.

### Source language

A process owns sixteen four-bit RAM digits. Its controller digit has index `control`. Each invocation first replaces the controller value q by $((double?2:1)q+step)\bmod16$, then executes the actions in order. Defaults are an increment of one, no doubling and entry at zero. The `double` field is Boolean. The step is a nibble. `entry` is a byte and the layout wraps over address 255. Control and payload indices are zero based. All arithmetic wraps modulo sixteen. The destination i must differ from the controller. A source digit j may be the controller.

| Action | Meaning |
|---|---|
| `["copy",i,j]` | Copy digit j to digit i |
| `["set",i,k]` | Store literal k |
| `["add",i,j]` | Add digit j to i |
| `["sub",i,j]` | Subtract digit j from i |
| `["bias",i,k]` | Add literal k |
| `["wait",n]` | Emit n idle instructions, with additional layout work where needed |
| `["below",k,a]` | Execute primitive action a if updated q is below k |
| `["unless",k,a]` | Execute primitive action a if updated q differs from k |
| `["repeat",n,body]` | Statically expand n copies of a list of primitive actions |

Only one level of nesting is accepted. The top level permits up to 128 actions, repeats up to 32 copies of up to 64 primitives, and waits up to 128. The 256-byte machine budget and seven-byte forward branch reach are additional hard limits. A conditional wait can exceed the span. The lowerer inserts return trampolines, jump-over instructions and alignment padding. Always use the measured and verified clock law for timing. A source action may span several guest ticks.

Every generated entry has packed registers 17 and flags zero. A return restores that guard. `parse` validates the source shape and `evolve(parse(source),ram)` evaluates a complete source return without the clock or public effects. `build(source,{watches,publish})` accepts ID4 board observations. The checked path admits opcode, post-instruction PC and control-digit RAM conditions. A payload watch, input-dependent flags on a branch, changes to the entry guard, nonempty wires on the single-device law, and other unproved cases can require ordinary execution. Use a plan without the claim for such a board.

## Three routes to the same virtual machine

```js
const C=require("./web/chronicle.js");
const a=C.build({control:3,step:5,body:[["add",1,2]]});
const verified=C.compile(a.devices,[],a.proof);
const raw=C.compile(a.devices,[],null,{native:false});
const claim=C.discover(a.devices,[],a.start);
const inferred=C.compile(a.devices,[],claim);
console.log([verified,raw,inferred].map(p=>p.run(a.start,5000).states));
```

With evidence, the checker reconstructs every row from the ROM and accepts exact agreement only. `C.verify(devices,wires,claim)` returns a detached reconstructed claim. Invalid claims raise `InvalidLaw`, or an argument error for malformed input. The runtime does not use unverified columns. `discover` tries each RAM slot at a supplied entry guard. It returns the first acceptable law or null. It uses the same symbolic analysis as the checker. This route can spend substantial time inferring information that the source supplied directly. A null claim uses the adaptive selector on frozen Continuity.

`run` and `runBig` answer clock deadlines. `measure` and `measureBig` ask for a number of returns to the incoming phase. Number limits are $2^{48}$ ticks and $2^{40}$ returns. BigInt requests require a nonnegative BigInt. Successful results use the numeric type of the request. `status` is `deadline` or `published`. The latter takes precedence even at an exact deadline. Always consume `elapsed`, `states`, `hits` and `counts` together. Handle a publication before issuing the next request.

A return count from an arbitrary interior PC refers to that PC's phase. Chronicle delegates that request to the inherited engine. For a long clock request starting inside a return, the engine probes at most 256 instructions for the next certified entry. It restarts via the fallback from the original input if it cannot establish a valid bridge or sees a publication. No speculative reply is externally committed. When a bridge changes the counting origin, `work.rounds` and `work.partial` are null. `info().probed` counts the actual probe work including failed probes.

`powerBits` caps stored binary powers per controller cycle from 0 through 4096, default 2048. Each payload matrix uses 256 bytes of typed-array storage. `info().powerBytes` reports that storage, excluding object overhead, transient values and the fallback. Individual multiplications can allocate additional scratch memory. A request exceeding the power limit can throw `Refusal`. Do not interpret refusal as a partial answer. For native fallback build `make -C ../continuity native` first. The exact law path itself has no native dependency.

`describe(states)` requires a matching entry. It gives the transient length, phase, period in returns, rational timing certificate and first public tick or null. `certificate()` on a checked plan returns a fresh copy. A raw plan exposes the inherited Continuity certificate interface. Work fields `built`, `applications` and `probes` count new matrix powers, matrix-vector applications and clock corrections. `steps + folded = elapsed` on successful single-device requests. The step ledger describes guest accounting. Price setup, verification, rejection and memory independently.

## Compose two processes

```js
const C=require("./web/chronicle.js");
const a=C.build({control:4,body:[["below",3,["add",1,3]]]});
const b=C.build({control:9,step:5,body:[["add",8,9]]});
const system=C.connect([a,b],{size:1,wires:[
  {process:0,digit:0,mode:"add",value:3},
  {process:1,digit:0,mode:"xor",value:8,every:3n,phase:1n}
]});
const t=1n<<128n;
const r=system.run([0],0n,t);
console.log(r.ram,r.counts,r.outputs.map(x=>x.states),system.info());
```

A recurrent, uninterrupted entry exports its exact return clock with `stream(states)`. Each port chooses the producer by index. A divider `every` with `phase` and optional repeating `pattern` act on the return stream. A private bus can use constant deliveries or sample other private bus digits, with optional public and read barriers. The bus never mutates the source devices. Each producer is evaluated from its retained starting state at the absolute stopping time, and the runtime cross-checks its return count. Supply the correct bus RAM at the start of a continuation. A port with a transient controller or a future publication cannot export this perpetual stream. Use `Fabric.compileBoard` for the separately documented board subset.

## History

`History.create(initial,advance,apply)` accepts structured-cloneable data and deterministic callbacks. `advance(state,delta,start)` returns the state after a nonnegative interval. `apply(state,edit)` applies an external change at that boundary. The callbacks receive copies. Use them on processes that can reach the requested time, with earlier public stops handled by their caller.

`at(t)` evaluates from the latest retained checkpoint or edit at or before t. `checkpoint(t)` appends a materialized state. `edit(t,input)` appends an edit and its resulting state. Edits and checkpoints have nondecreasing timestamps. Multiple same-tick edits retain insertion order. `fork(t)` shares the prefix through all records at t, inclusive, and returns an independent handle. `entries()` returns detached edits. A fork can evolve from its latest retained record through the chosen fork time. To choose a different same-tick ordering, fork from an earlier clock and reapply the desired edits.

With M retained records, binary ancestor pointers give logarithmic predecessor search. Appending a record uses logarithmic pointers plus one full state and any edit. Forks share prior nodes. State copies and advancing from the selected record are additional costs. Unlimited edit histories can consume unbounded memory. The offline factory stores a session in memory.
