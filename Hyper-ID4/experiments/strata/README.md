# Hyper-ID4 Strata

Strata builds on [frozen Mosaic](https://github.com/nampara-ai/chip/commit/77995e0bc77321bad0e3ca362f2ddefd4198dd87). A compiled process can export a clock with exact pulse counts and positions. Another process consumes the clock, combines it with other clocks, compiles its own state transformation, and exports a new clock. The compiler checks which relationships survive composition.

## Run

Use Linux, Node 24, Python 3, GNU Make and GCC supporting C17 and C++17. The native modules target the local CPU. No npm installation is required. Run the following commands from this directory.

~~~sh
make native
make test
make app
~~~

Open [the local workbench](http://127.0.0.1:8787/) for the factory, demand-response grid and pulse cascade. [The workbench guide](sdk/Workbench.md) includes an independently calculable example at a quintillion ticks. For browser tests, use Python Playwright with a compatible Chromium binary and run make browser CHROME=/path/to/chromium. The full evidence replay and measurement commands appear in the [protocol](Protocol.md).

## Example

~~~js
const S=require("./web/strata.js");
const {cascade}=require("./app/scenarios.js");
const p=S.compile(cascade().spec);
const s=p.initial(),t=10n**18n;
const g=p.hierarchy(s);
const checked=p.verify(s,g.proof());
console.log(g.info());
console.log(checked.advance(s,t).state.parts.at(-1));
console.log(p.advance(s,t,{node:3,event:"pulse"}).hit);
~~~

The unedited cascade has its first final-stage pulse at tick 7,791,856. There are 128,339,275,655 pulses through the deadline. Its clocks and matrices are ordinary application declarations. The compiler is separate from the application and the laboratory.

## SDK

Inputs follow [Mosaic's normalized program and snapshot contract](../mosaic/sdk/Relationships.md). The observation is the complete endpoint at the requested tick or first watched mark, every wire count, tied lanes and all sorter guest instruction charges. A tick advances all nodes and samples their marks, then applies deliveries in declaration order. Interventions separate queries. A tick, a completed machine row, an ID4 instruction and a host clock are different units.

| Entry point | Purpose |
| --- | --- |
| S.compile(spec,options) | Compile the Mosaic declarations and native image. Options go to the underlying Mosaic compiler. |
| S.compose(children,bridges) | Remap child ports and compile the combined declarations under the full wire order. |
| p.initial(), p.edit(s,node,action) | Obtain reset state or a fresh edited snapshot. |
| p.direct(s,dt,watch) | Bounded literal ticks, including guest interpreter calls. |
| p.native(s,dt,watch) | Single-addon event execution with zero recurrence skipping. |
| p.orbit(s,dt,watch) | Native full dynamic recurrence with a BigInt extension. |
| p.mosaic(s,dt,watch) | Frozen Mosaic calendar. |
| p.advance(s,dt,watch) | Automatic selection within a persistent session. |
| p.session(options) | Independent adaptive policy sharing the compiled program. |
| p.hierarchy(s,options) | Construct a checked runner. Inspect info().accepted, reason, depth and periods. |
| g.proof(), p.verify(s,claim,options) | Copy and check a detached hierarchy certificate. Use structured clone to preserve BigInts. A refused hierarchy has a null certificate. |
| p.history(), p.product(s), p.relations | Retained Mosaic history, original product and relationship APIs, with their original execution semantics. |

The unchanged module-level S.verify(source,proof) checks a Mosaic declaration proof. The plan-level p.verify checks a Strata hierarchy. Use BigInt for times and counter totals. A call returns state, hit and work. State and hit are semantic. Physical work fields and prices depend on the route.

* [Native scheduling, instruction accounting and bounds](sdk/Native.md)
* [Automatic selection, reusable returns and wide queries](sdk/Selector.md)
* [Hierarchical proof, certificate checks and clock composition](sdk/Hierarchy.md)
* [Correctness and boundary panel](sdk/Panel.md)
* [Paired measurements and ledger checks](sdk/Measurements.md)

The hierarchy accepts optional attempts, signals and cells. Defaults are 256 probe steps per feedback core, 4,096 materialized input events and 262,144 estimated matrix entries. Maxima are 4,096, 65,536 and 4,194,304 respectively. Resource limits can cause a route to decline. If every suitable method exhausts its budget, the request fails explicitly. The supported semantics cover timed finite machines and sorter routines with constant wire actions. Time-dependent external inputs, unobserved analog behavior and unrestricted executable programs require other models.
