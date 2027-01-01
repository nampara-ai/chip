# Hyper-ID4 Mosaic

Mosaic builds on [frozen Cadence](https://github.com/nampara-ai/chip/commit/a58b8d4cda048d15b366711638add867de5e312c). It composes timed machines and verified sorter cells with feedback, intervening edits and watches. The compiler treats relationships as executable, checked records. A clock selector can feed another selector. Two independence proofs can combine. Two valid child programs may require a different delivery plan after wiring them together.

## Start

Use Linux, Node 24, Make, Python 3, GCC with C17 and C++17, and taskset for measurements. No npm installation is required. From this directory run `make test` and `make app`. Visit [the control room](http://127.0.0.1:8787/) and follow the [dispatch outage and load shedding exercises](sdk/Applications.md). Use `make browser CHROME=/path/to/chromium` with Python Playwright for the two viewport checks. For the frozen campaign see the [protocol](Protocol.md).

## Six stages

1. **Represent laws and relationships.** [Machine](sdk/Machine.md) defines timed affine processes and the restricted Foundry adapter. [Relationships](sdk/Relationships.md) shows how to propose, inspect, verify, compose and invalidate proofs.
2. **Compile clocks and communication.** [Composition](sdk/Composition.md) derives pulse rank, selection and coincidence. Private writes can accumulate under checked commutation. The calendar respects declaration order and watch boundaries.
3. **Find independent horizons.** [Horizon](sdk/Horizon.md) computes the expiration of a local sorter condition and hands difficult boundaries back to Cadence. A node can remain unevaluated through unrelated activity.
4. **Close feedback and compose systems.** [Feedback proof](sdk/Composition.md) explains how to recover a repeated control schedule and exponentiate changing payloads. Each connected group gets its own period, with a scheduler for uncovered groups.
5. **Retain interventions and price calls.** [History](sdk/Relationships.md) stores occurrences, shares branches and projects ancestor cones. The [two selection policies](sdk/Composition.md) charge attempts and make advisory decisions.
6. **Exercise the model.** The [applications](sdk/Applications.md) use the public compiler. The [event-driven](sdk/Control.md) and [recurrence](sdk/Orbit.md) C++ controls implement separate host algorithms. The [graph](sdk/Draw.md), [cycle](sdk/CycleChecks.md) and [mutation](sdk/ProofChecks.md) campaigns check exactness.

## A coupled system

Run this example with Node from this directory after `make native`.

```js
const M=require("./web/mosaic.js");
const station=delay=>({kind:"machine",width:1,rows:[
  {next:1,delay,emit:true,matrix:[[3,1]]},
  {next:0,delay:11,emit:false,matrix:[[1,0]]}
]});
const reset=(from,to)=>({from,to,event:"pulse",action:{op:"goto",value:0}});
const p=M.compile({nodes:[station(3),station(5)],wires:[reset(0,1),reset(1,0)]});
const s=p.initial(),product=p.product(s);
console.log(product.info(),product.advance(s,10n**30n).state);
console.log(product.advance(s,10n**30n,{node:1,event:"pulse"}).hit);
```

The first pulse is at tick 3. It resets the second station, which now emits at tick 8 and resets the first. The pair repeats a control schedule of eight ticks. Payloads and counters still change. The second query stops at tick 8 after processing every tied command.

## Semantic boundaries

Node indices and wire order are public. A tick advances all autonomous nodes, samples events and applies selected deliveries in declaration order. A wired delivery affects the next tick's decisions. Query endpoints include the final tick. The observation includes all state, all wire totals, exact sorter calls and guest instruction prices, and an optional earliest mark with its tied lanes. Host actions and timed machines have their own declared semantics. ID4 charging covers the sorter routines. One virtual tick can cover many guest instructions. Application time, guest clocks and host elapsed time have different units.

The SDK accepts plain data and BigInt time. Global tick and sorter counter values are below two to the power 4,096. It supports up to 512 nodes and 4,096 wires. Size, search and interaction limits can produce a refusal. The compiler contains no workload catalogue. Application declarations, controls and expected answers live outside the engine. Arbitrary external edits enter at explicit boundaries. Returning every internal bus transition, modeling transistor physics and compiling arbitrary C fall outside this observation contract.
