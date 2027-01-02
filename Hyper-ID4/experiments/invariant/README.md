# Invariant

Invariant extends [Residue](../residue/README.md) and [Phase](../residue/phase/README.md) for exact queries on networks of [Mosaic machines](../mosaic/sdk/Machine.md). A query specifies an entering state, a relative duration and an optional pulse watch. It returns the full state through the requested tick or the complete first watched batch, including wire counts, ages, control states and payloads. The largest absolute time is $2^{4096}-1$. These are mathematical machine ticks. Elapsed host time depends on the program and observation contract.

## Start

From this directory use Linux, Node 24, Python 3, GNU Make and a C++17 compiler. Run `make native`, then run the example with Node.

~~~js
const {compile}=require("./web/invariant.js");
const nodes=[{kind:"machine",width:2,rows:[
  {next:0,emit:true,delay:2,matrix:[[1,0,5],[3,2,7]]}
]}];
const wires=[["add",0,3,991],["xor",1,7,997],["set",1,6,1009]].map(
  ([op,digit,value,every])=>({from:0,to:0,event:"pulse",every,action:{op,digit,value}})
);
const p=compile({nodes,wires}),s=p.initial(),dt=10n**18n;
console.log(p.advance(s,dt));
const law=p.feedback(s);
if(law.cost().accepted){
  console.log(law.info().local);
  const verified=p.verifyFeedback(s,law.proof());
  console.log(verified.advance(s,dt+1n));
}
~~~

## Interfaces and proofs

* [Observer](sdk/Observer.md) discovers the persistent subspace of a receiver, checks every nonlinear action against it, counts incoming contributions and reconstructs the remaining state from a bounded suffix. [Ordered floor sums](sdk/Floors.md) prove the power reduction and two ways to sum deliveries over independently ticking calendars. The general algorithm handles singular matrices and long rotation orders.
* [Trajectory](sdk/Trajectory.md) discovers independent payload coordinates across every row and compiles separate schedules for incoming sources. Use `p.trajectory()`, check `.accepted` and `.reason`, then `p.verifyTrajectory(law.proof())`. Accepted laws support all legal starting states for the declaration.
* [Selection and sparse delivery](sdk/Policy.md) describes `p.session({uses,profiles,reuse:false})`, `session.advance(s,dt,watch)` and `session.info()`. The plan's `advance` and `info` share a default session. `p.native` explicitly requests the bounded Strata event worker. The automatic path may delegate to Residue. On a refusal the inherited fallback can reach a resource limit.
* The [Residue API](../residue/README.md) applies to probe, feedback, project, native, orbit and window. Invariant feedback proofs are versioned by type. Check `law.cost().accepted`, `law.matches(s)`, the actual return route and the local laws in `law.info()`. Rebuilding a proof uses the compiler's own discovery logic. Independent arithmetic, schedule and full-state references supply separate checks. A feedback law built under a reduced grant should be verified with that grant. A probe and a build have separate grants.
* All methods expect plain validated declarations and states. Counters and durations use BigInt. A watch has the form `{node:0,event:"pulse"}`. The caller supplies a new state at an intervention. Intermediate external reads require their own queries. The two-bit projection API remains an explicitly partial observation.

## Laboratory

Run `make test legacy` for the fixed checks, deliberate compiler corruption and earlier campaigns. Use `make parent` to replay the unchanged parent. See the [protocol](Protocol.md), [arithmetic checks](sdk/AlgebraTests.md), [fixed checks](sdk/Fixed.md), [observer trials](sdk/ObserverTests.md), [independent clocks](sdk/ClockTests.md), [long orders](sdk/Long.md) and [selection benchmark](sdk/Selection.md). The compiler imports no laboratory code. This experiment targets the structured network language. Arbitrary CPU binaries and hardware timing outside the model remain outside its scope.
