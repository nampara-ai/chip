# Residue

Residue builds on [frozen Spectrum](https://github.com/nampara-ai/chip/commit/60daef522a299eea041490059753c1e55758e7d1). Its input is a [Mosaic machine network](../mosaic/sdk/Machine.md), entering state and integer duration. Its normal execution contract covers the complete state and first watched pulse at a simultaneous batch boundary. A separate projection interface supplies a smaller, explicitly typed observation.

* [Memory](sdk/Memory.md) proves when a suffix determines the payload despite changing control phases, arbitrary incoming values and scheduled resets.
* [Series and Tail](sdk/Series.md) prove exact two-bit observations from pairs of wires, then give a sufficient condition for restoring every digit by a short suffix. A persistent part of the state may survive forever.
* [Selection](sdk/Policy.md) covers cold requests, phase changes, state reuse and the cost of trying.
* [Protocol](Protocol.md) sets the scoring rules. The laboratory includes [memory](sdk/MemoryTests.md), [higher interactions](sdk/TailTests.md), [dense controls](sdk/DenseTests.md) and [timing](sdk/Timing.md).

## First run

Use Linux, Node 24, Python 3, GNU Make and a C++17 compiler. Run `make native` here, then run the example with Node from this directory.

~~~js
const {compile}=require("./web/residue.js");
const rows=[{delay:1,next:0,emit:true,matrix:[[0,2,1],[1,0,3]]}];
const nodes=[{kind:"machine",width:2,rows}];
const wires=[97,101,103].map((every,j)=>({
  event:"pulse",from:0,to:0,every,action:{op:"xor",digit:j%2,value:2*j+1}
}));
const p=compile({nodes,wires}),s=p.initial();
const law=p.feedback(s),dt=10n**90n;
console.log(law.info().local);
if(law.cost().accepted){
  const checked=p.verifyFeedback(s,law.proof());
  console.log(checked.advance(s,dt).state);
}
const view=p.project(s);
if(view.accepted)console.log(view.advance(dt));
console.log(p.native(s,20000n));
~~~

## SDK

The [Spectrum API](../spectrum/README.md) applies to `native`, `orbit`, `advance`, `session`, `window`, `probe`, `feedback` and `verifyFeedback`. Use BigInt durations. The upper time limit is 2^4096−1 including entering time. Each caller edit creates a new input. Reuse a law after checking `law.matches(input)`. The guards cover controls, ages, all outgoing pulse residues and any low bits required by inherited local laws. The new Memory and Tail proofs work across payload changes. Probe and build grants are separate. A refused or mismatched runner can delegate to inherited execution. Inspect the returned route and actual scope when counting coverage.

`p.project(s,limits)` compiles for this specific input. Its `accepted` flag, refusal `reason` and `proof()` expose the decision. On acceptance `advance(dt)` returns `{bits:2,observation}` including the exact control fields, time and counters. Each payload digit is reduced modulo four. The caller must keep this wrapper and avoid using its observation as the input for full execution. Projection supports machine networks with ADD, XOR and goto. SET and cells are refused. Projection has no watch argument or automatic fallback. This route is separate from the automatic selector. A request for full state always requires a complete law or exact execution.

Use `p.verifyProjection(s,view.proof(),limits)` or `p.verifyFeedback(s,law.proof(),limits)` to reconstruct and strictly compare a certificate under the original grant. Both share compiler code. The trajectory references and deliberate fault tests supply independent evidence. These are executable checks and written mathematical proofs of the stated algorithms. The JavaScript implementation has no machine-checked correctness proof.

The discovery order considers heavy delivery or row schedules first for Memory. On failure the inherited coordinate solver can expose a coupled block. An unsplit block with at least three inputs is eligible for Tail. Remaining routes come from Spectrum subject to the available grant. The gates and selector coefficients are engineering choices. They affect reach and price. They supply no premise for mathematical equality.
