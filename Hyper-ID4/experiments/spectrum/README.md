# Spectrum

Spectrum extends [frozen Axis](https://github.com/nampara-ai/chip/commit/27589338651da27d6a9601363f75683792da1532) on its own research branch. Its input is the [Mosaic declaration](../mosaic/sdk/Machine.md), an entering state and an integer deadline. It searches the program for coordinates in which smaller exact calculations suffice. Every calculation owes the complete architectural answer at the chosen observation boundary.

* [Coordinate discovery](sdk/Basis.md) develops simultaneous modular projections, overlapping observations and independently projected differences.
* [Frames and clocks](sdk/Frames.md) derives moving coordinates, the ordered word compiler and finite-window evaluation.
* [Interaction bounds](sdk/Interactions.md) proves a way to drop higher mixed effects in nonlinear feedback.
* [Selector](sdk/Policy.md) gives the reuse guards, pricing and resource accounting.
* [Registered protocol](Protocol.md), [clock tests](sdk/Drift.md), [coupled ring tests](sdk/MixedTests.md) and [timing rules](sdk/Timing.md) describe the laboratory.

## First run

Use Linux, Node 24, Python 3, GNU Make and GCC with C++17. Run `make native` from this directory. Run the following example with Node from the same directory.

~~~js
const S=require("./web/spectrum.js");
const n=5;
const matrix=Array.from({length:n},(_,i)=>
  Array.from({length:n+1},(_,j)=>j===n?i+1:j===i?3:j===(i+1)%n?2:0));
const nodes=[{kind:"machine",width:n,rows:[{delay:1,emit:true,next:0,matrix}]}];
const wires=[11,13,17,19,23].map((every,digit)=>({
  from:0,to:0,event:"pulse",every,action:{digit,op:"xor",value:3}
}));
const p=S.compile({nodes,wires}),s=p.initial();
const view=p.probe(s);
console.log(view.info());
if(view.matches(s)){
  const runner=view.feedback(s);
  console.log(runner.info());
  if(runner.cost().accepted){
    const checked=p.verifyFeedback(s,runner.proof());
    console.log(checked.advance(s,10n**90n).state);
  }
}
console.log(p.window(s,20000n));
console.log(p.native(s,20000n));
~~~

## Interface

The [inherited session](../axis/sdk/Policy.md) and [state contract](../lattice/sdk/Policy.md) apply. Use `p.advance(s,dt,watch)` for a retained default session. Use `p.session({uses:4,reuse:false})` for an independent adaptive history with a four-request forecast and endpoint reuse disabled. The actual returned route identifies the engine that answered. A watch on a machine names its node index and the pulse event. A match ends the query after every simultaneous delivery. Observe another tick or edit a state by issuing another query. External edits are explicit. Event enumeration and observation of intermediate writes inside a simultaneous batch lie outside this interface.

`p.native` executes the conventional event worker with no orbit skipping. `p.orbit` allows return detection. `p.window(s,dt,watch,limits)` evaluates ordered deliveries within this deadline. A successful window returns accepted, state, hit and work. A refusal returns accepted false, reason and work. Windows are an explicit option. Their event budget depends on the requested horizon.

`p.feedback(s,limits)` attempts a reusable law. Inspect `cost().accepted`, `info().local`, `matches(s)` and `proof()`. Refusal gives a null proof. On a miss, `advance` can delegate to the inherited implementation, whose own budgets can expire. Accepted local methods can include Coordinates, Frames, Interactions or inherited solvers. Widths refer to the reduced blocks. A baseline calculation can retain the full affine width. Local period describes the controller and delivery schedule. The work field skipped counts a conservative whole-period span.

`p.probe(s,limits)` performs clock and dependency discovery. Inspect its groups, estimates and charges through `info()` and `cost()`. The probe can be reused via `view.feedback(anotherState,limits)` when `view.matches(anotherState)` holds. Probe matches preserve controls, ages and source residues. The final runner may additionally require low payload bits. Each operation has its own grant up to 32,768 steps, 131,072 lifts, 4,000,000 space units, 48,000,000 work units and 262,144 tape entries. These are structural charges. The units differ from elapsed time and heap bytes.

A proof is a structured-cloneable value with big integers. Use `p.verifyFeedback(s,claim,limits)` to rebuild and compare the certificate, including the original probe grant for a probed build. Use the same compilation limits for replay. This check shares the compiler implementation. The mathematical arguments, independent trajectory calculations, scalar tests and deliberate faults address separate sources of error.

## Reproduction

Run `make test` for the mathematical tests and instrument challenges, `make legacy` for the two earlier Axis panels, `make parent` for the full parent release, `make frozen` for the integrity chain and `make draw` for deterministic primary replay using the recorded key. Run `make measure CPU=3` on an available logical CPU to collect a separate timing series in Hyper-ID4/build/spectrum. The release adds a second registration and an evidence replay entry point.
