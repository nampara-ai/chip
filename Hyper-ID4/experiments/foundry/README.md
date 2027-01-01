# Hyper-ID4 Foundry

[Results](Results.md) · [Native evaluator](sdk/Native.md) · [Language and discovery](sdk/Discovery.md) · [Factory compiler](sdk/Factory.md) · [Interactive workbench](sdk/Workbench.md) · [Test protocol](Protocol.md)

Foundry extends [frozen Chronicle](https://github.com/nampara-ai/chip/commit/09711714e270352e0630cacebe7c93fb5569b5f3). It answers clock and return queries for a checked family of digital ID4 programs. A separate application compiler emits ID4 routines for an interactive parcel sorter. Both take ordinary program inputs. The timing ROMs, seeds and expected states live in the laboratory and evidence directories.

## Try the workbench

Run `make app` here and open `../../build/foundry/Foundry-Factory.html` in a browser. The single file works offline. Find the next full buffer, step back one tick and fork a timeline. Change a gate and compare deliveries. Use **Check replay** and **Inspect ROM** to step through a captured ID4 routine with registers, flags, RAM and the corresponding source assignment visible.

The factory runs its schedule in JavaScript. Its emitted routines decide what happens at each arrival or service event. The direct path interprets those ROMs. The analytical path reuses checked routine tables, lane transitions and repeated cell states. Host ticks, logical ID4 clocks, actual instructions and table lookups have separate counters.

## Try the executable checker

From this directory on Linux, run `make native` and use Node 24.

```js
const F=require("./web/foundry.js");
const a=F.build({entry:249,controls:[6,13],body:[
  ["xor",6,13],["bias",6,1],["add",13,6],
  ["below",13,7,["add",0,2]],["bias",2,5]
]});
const p=F.infer(a.devices,a.wires,a.start);
const y=p.runBig(a.start,10n**24n+41n);
console.log(y.states,y.elapsed,y.work);
```

The inference call receives the executable, observation policy, wires and entry state. The checker reconstructs every qualifying control transition. For a guarded plan, up to two RAM digits can steer each other nonlinearly and choose different payload operations and clock costs. The remaining digits must admit an affine update modulo sixteen for each control value. A checked bank can reuse matrix products across starting phases even when an update destroys information.

The C kernel serves one guarded device with a first positive PC return within 256 instructions and a proven publication policy. An unrecognized executable uses the inherited selector and its own resource limits. Arbitrary changes to the controller during a query, analog dynamics and external access traces lie outside the model. Stop at each external observation or edit and resume from the resulting state.

## Reproduce

Use GCC, GNU Make, Python 3, Node 24 and Linux with taskset. Run all commands from this directory. The browser check additionally needs Python Playwright and a Chromium executable.

```sh
make baseline
make -f Release.mk replay-all
make browser CHROME=/absolute/path/to/chromium
make challenge CPU=3
make -f Release.mk paired CPU=3
```

Choose an allowed core on the local host. The baseline replays the parent. Replay verifies hashes, builds the local module, runs fixed tests and sanitizers, regenerates the blind correctness totals and checks stored measurements. The supplemental replay checks the [separately written transfer trial](transfer/Protocol.md), [paired C comparison](paired/Protocol.md) and cache diagnostic. The browser target exercises two viewports. The challenge repeats the long scalar scans and JIT measurements, writing fresh reports under `../../build/foundry`. A clean build on the measurement machine keeps the native code and CPU flags aligned. The paired target reruns the same-process warm C comparison. The evidence tracked here remains unchanged.

## Review trail

The [published freeze](https://github.com/nampara-ai/chip/commit/632a20aa75e309659bb59662044c345d42f93c4d) fixes the compiler, application, SDK proof arguments, generators and pass criteria. The random seed was drawn after publication. The [results](Results.md) separate ordinary guest execution from mathematical queries, construction from reuse, and host orchestration from guest work.
