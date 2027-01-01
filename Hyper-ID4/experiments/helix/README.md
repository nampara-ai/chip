# Hyper-ID4 Helix

Helix builds on [frozen Strata](https://github.com/nampara-ai/chip/commit/f3bf18c1838701325de85dbfd42815ffe2d65e3c). It compiles feedback among timed machines, derives a bound on the start of periodic behavior and selects among exact execution methods using the request history and the work left after a return. All older processors, proofs and experiments remain in their original directories.

## Run

Use Linux, GNU Make, GCC with C17 and C++17, Python 3 and Node 24. Strata builds its own native module and frozen Mosaic controls. No npm installation is required. From this directory run

~~~sh
make native
make test
~~~

Try a network whose two machines restart each other. The second wire into the first machine also changes its payload by a nonlinear XOR.

~~~js
const H=require("./web/helix.js");
const unit=delay=>({kind:"machine",width:1,rows:[
  {delay,next:1,emit:true,matrix:[[5,1]]},
  {delay:19,next:0,emit:false,matrix:[[1,3]]}
]});
const jump=(from,to)=>({from,to,event:"pulse",action:{op:"goto",value:0}});
const spec={nodes:[unit(3),unit(5)],wires:[
  jump(0,1),jump(1,0),
  {from:1,to:0,event:"pulse",every:3,phase:2,action:{op:"xor",digit:0,value:1}}
]};
const p=H.compile(spec),s=p.initial();
const law=p.feedback(s);
console.log(law.info());
const checked=p.verifyFeedback(s,law.proof());
console.log(checked.advance(s,10n**40n).state);
console.log(p.advance(s,1000n,{node:1,event:"pulse"}).hit);
~~~

A jump received at a tick cannot erase a pulse already sampled on that tick. The first machine emits at tick three. The second restarts, emits at tick eight and immediately activates the divided XOR. Both deliveries at tick eight are included in the watched state.

## Guides

* [Public API, guards, budgets and automatic selection](sdk/Policy.md)
* [Compiled affine transient bound and independent checks](sdk/Anchor.md)
* [Control recurrence, nonlinear payload proof and exponent reduction](sdk/Feedback.md)
* [Correctness campaign and independent oracle](sdk/Campaign.md)
* [Timing design, controls and data validation](sdk/Timing.md)
* [Mutation audit and the missed fault](sdk/Sensitivity.md)
* [Freeze protocol and replay](Protocol.md)

The new feedback compiler supports machine-only networks of bounded event complexity. A sorter introduces different dependencies and stays on Strata. The earlier hierarchical compiler remains available for sparse acyclic graphs. A large control period, large residue orbit or a resource cap can lead to a decline. The input can then be evaluated by the other exact routes within their own limits.
