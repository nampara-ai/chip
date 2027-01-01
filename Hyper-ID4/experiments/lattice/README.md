# Hyper-ID4 Lattice

Lattice extends [frozen Helix](https://github.com/nampara-ai/chip/commit/9a8ad7d21d050b4c1cc22096f2e0071423a5e470) with independent receiver schedules, recursive compilation of nonlinear updates and a selector that prices both phase alignment and repeated observations. This is a Node research runtime for timed Mosaic programs. The predecessor experiments and native engines remain in their own directories.

From this directory use Linux, GNU Make, GCC with C17 and C++17 support, Python 3 and Node 24. Run `make native`, then `make test`. No npm dependencies are required.

~~~js
const L = require("./web/lattice.js")
const unit = delay => ({
  kind:"machine", width:1,
  rows:[{delay, emit:true, next:0, matrix:[[3,1]]}]
})
const wire = (to,every) => ({
  from:0, to, event:"pulse", every, phase:1,
  action:{op:"xor", value:5, digit:0}
})
const plan = L.compile({
  nodes:[unit(1),unit(3),unit(5)],
  wires:[wire(1,101),wire(2,103)]
})
const origin = plan.initial()
const law = plan.feedback(origin)
console.log(law.info().local)
const verified = plan.verifyFeedback(origin,law.proof())
console.log(verified.advance(origin,10n**50n).state)
console.log(plan.advance(origin,900n,{node:2,event:"pulse"}).hit)
~~~

The source emits each tick. The two incoming sequences reach their first destinations on ticks 100 and 102. The receiver operation lists repeat every 303 and 515 ticks respectively. Their payloads can have other periods. The watched machine first emits at tick five.

## SDK

* [Receiver clocks, proof and compressed row intervals](sdk/Clocks.md)
* [Recursive decomposition, rank bound and correctness](sdk/Split.md)
* [Public interface and selector](sdk/Policy.md)
* [Frozen experiment and replay order](Protocol.md)
* [Blind network design and independent references](sdk/Campaign.md)
* [Timing and controls](sdk/Timing.md)
* [Helix declarations and parent API](../helix/sdk/Policy.md)
* [Underlying machine semantics](../mosaic/sdk/Machine.md)
