# Relay SDK

[Implementation](web/relay.js) · [Design](Design.md) · [Steward API](../steward/API.md) · [Routing study](bench/Protocol.md)

Relay exports compile and Refusal. It retains the [Steward policies, options, methods and graph inspection fields](../steward/API.md). The default auto policy uses [Context's unchanged ordinary chooser](../context/web/policy.js). Use the scalar policy for direct single-device execution or steward for a forced graph. Setting adaptive to false controls admission and search, independently of the execution policy. A program, wiring or observation change requires a new plan.

## Inspect a choice

Run from the Relay directory under Node 24. The optional uses estimate counts ordinary calls including the first one.

```js
const {compile}=require("./web/relay.js");
const {program}=require("../weave/tests/span.js");
const {devices,wires,seed}=program(3);
const p=compile(devices,wires,"auto",{uses:2});
const states=[seed(1,0)];
const a=p.measure(states,1);
const b=p.measure(a.states,2**32);
console.log(a.work.mode,b.work.mode,b.work.selection.reason);
console.log(b.work.rounds,b.work.steps+b.work.folded===b.elapsed);
```

The example prints `dense steward amortized` and `4294967296 true`. The work field mode names the actual evaluator. The selection object gives the requested decision, dense flag, reason and actual mode. Ordinary nonzero automatic calls also report estimated price, marginal, roundPrice, horizon, credit and rent. Predictions use historical scalar units. They can misprice new host environments, short runs, graph misses and newly edited inputs.

## Limits

Each call begins with fresh counters. The digital observation contract, stopping rules, capacity limits and fallback behavior follow Steward. Honor public hit bits and any reported cut. Use nonnegative safe integer clock queries through 2^48 and return queries through 2^40. BigInt calls go directly to the graph under auto and leave the ordinary-call forecast untouched. Explicit scalar calls accept BigInt within the ordinary range. Unbounded scalar work can take substantial host time. Weave's automatic rank shortcut remains available through its own entry point. Relay controls direct execution and Steward's graph, with the inherited fallback on refusal.
