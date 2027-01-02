# Concord

Concord builds on [Invariant](../invariant/README.md) and [Batch](../invariant/batch/README.md). It answers full-state questions on [Mosaic machine networks](../mosaic/sdk/Machine.md). A tick is a unit of virtual time in this model. The answer includes the state at the deadline, or through the first watched pulse, with the entire simultaneous batch committed.

Run `make native` on Linux with Node 24, GNU Make, Python 3 and a C++17 compiler. From this directory run the example with Node.

~~~js
const {compile}=require("./web/concord.js");
const nodes=[{kind:"machine",width:2,rows:[
  {next:0,emit:true,delay:97,matrix:[[1,0,1],[1,1,3]]}
]},{kind:"machine",width:0,rows:[{next:0,emit:true,delay:149,matrix:[]}]}];
const wires=[[0,"xor",3],[1,"xor",5],[0,"add",3]].map(
  ([digit,op,every])=>({from:1,to:0,event:"pulse",every,phase:every-1,action:{digit,op,value:1}})
);
const p=compile({nodes,wires}),s=p.initial(),t=10n**18n;
const session=p.session({uses:2});
console.log(session.advance(s,t));
console.log(session.advance(s,t+1n,{node:1,event:"pulse"}));
const law=p.feedback(s);
if(law.cost().accepted){
  const checked=p.verifyFeedback(s,law.proof());
  console.log(checked.info().local,checked.advance(s,t));
}
~~~

## What executes

* [Kernel](sdk/Kernel.md) compiles a complete basis of one- and two-digit blocks with constant row gaps. Inspect it with `p.kernel()` and rebuild with `p.verifyKernel(law.proof())`. A failed chart returns undefined.
* [Forget](sdk/Forget.md) proves a uniform suffix bound when row maps lose their input bits and all intervening actions preserve the relevant congruences.
* [Paired](sdk/Paired.md) finds a short shared control recurrence with private receiver calendars. It handles control feedback and preserves the order of tied commands.
* [Signal](sdk/Signal.md) solves long nonlinear receiver schedules by discovering small observations, cancelling shared contributions and composing chronologically ordered action tables. [Grid](sdk/GridTests.md) tests conflicting selectors on one digit.
* The [automatic session](web/concord.js) first tries Kernel then Forget on autonomous one-row graphs, or Paired on small graphs with control commands. A bounded sparse attempt requires at most a billion ticks and estimated traffic at most 32768. Over a billion ticks the next options are an eligible retained law, the inherited trajectory solver for autonomous controls, and a fresh guarded feedback compilation. Batch reductions for adjacent matching selectors are checked on the original program. All other requests can reach the parent session and its resource limits. These are cost choices. The mathematical guards determine correctness.
* The machine-only path takes plain immutable-by-contract inputs. Its initial counters are zero. Use BigInt for counts, elapsed duration and absolute tick, with tick below two to the power 4096. Supply an edited snapshot for an intervention. Query each externally required observation. No external callback fires inside a compressed interval. The bounded direct event scheduler `p.native` accepts durations through one billion ticks. `p.orbit` and `p.base()` give access to inherited functionality. Cell networks and an explicit second argument other than undefined to compile delegate to Invariant.
* `p.advance` uses a default session. `p.session({uses,profiles,reuse,meter,probe,attempts})` accepts the inherited settings. Profiles bounds the outer guarded-law cache. Uses and the remaining settings influence delegated selection. A session can retain mathematical laws with answer reuse disabled. Inspect each returned route and `session.info()`. The skipped field is inherited route accounting, unsuitable for inferring actual host work. The timing study checks native execution separately.
* `p.certificate()` and `p.verify(claim)` expose the Batch relation. `p.feedback(s,limits)` returns a plan with cost, info, matches, advance and proof methods. Check `cost().accepted` before relying on it. Calls outside a law's guards can reach the inherited fallback. `p.verifyFeedback(s,claim,limits)` reconstructs the canonical description with the same limits, including the original declaration, reduction where applicable, clock guards and local proofs. The checker shares implementation code with discovery. See the [protocol](Protocol.md) for independent checks.

## Laboratory

Use `make test legacy` for fixed and mutation tests and the earlier Batch panels. Use `make parent` for the frozen parent release. The [protocol](Protocol.md) specifies precommitted scores and cold and retained costs. The release adds a separate transfer panel and `make -f Release.mk replay-all`. All executable changes are confined to this experiment.
