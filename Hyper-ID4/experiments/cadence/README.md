# Hyper-ID4 Cadence

Cadence compiles [frozen Foundry](https://github.com/nampara-ai/chip/commit/c5e0fe46d179f4128dca3def7d3d6f99a7754d96) parcel-sorter schedules into exact event intervals. The observation includes every queue, cursor, switch, counter and bus, the first requested event with all tied lanes, and the number of guest routines and ID4 instructions the direct program would execute.

## Run

Use Linux, Node 24, a C17 compiler and Make. Run `make native` in this directory. This builds a local CPU-specific Node module, including the verified guest price table. No package installation is needed.

```js
const C=require("./web/cadence.js");
const p=C.create([{period:19,phase:5,lanes:[
  {period:23,phase:3,capacity:257},
  {period:29,phase:2,capacity:64},
  {period:41,phase:7,capacity:31}
]}]);
const s=p.initial();
const first=p.advance(s,1000000n,{cell:0,event:"full"});
const branch=p.edit(first.state,{cell:0,lane:1,enabled:false});
const x=p.advance(branch,5000n);
const y=p.direct(branch,5000n);
const far=p.advance(s,1n<<256n);
console.log(first.hit,x.work.clocks,y.work.steps,far.state,far.work);
```

## API

The [Foundry configuration and state contract](../foundry/sdk/Factory.md) applies. New plans receive a normalized immutable configuration. State snapshots are caller-owned. Advancing validates and copies the snapshot. Time, shipment, block and idle counters are nonnegative BigInts below $2^{4096}$. Keep the time and gate edits explicit. Use `history()` to branch and replay. Pass a watch with a cell index and event named `full`, `blocked` or `shipped` to stop at the first matching completed tick. A full watch detects a rising edge.

The public `advance` method computes aggregate observations and returns `lastCall:null`. The separate `direct`, `trace` and `images` members load frozen Foundry on demand for instruction inspection. `scalar` runs Chronicle tick by tick. Pass `{projection:false}` as the second argument to `create` to measure the native window and recurrence paths alone.

| Work field | Unit |
| --- | --- |
| calls, clocks | Logical Foundry guest routine count and instruction count |
| steps | Guest instructions physically interpreted during the advance, zero for analytical execution |
| windows, blocks | Native packet invocations and processed service or prefix blocks, including grouped idle blocks |
| records, repeatedCellTicks | Stored recurrence keys and summed additional cell ticks settled through recurrence |
| bulk, solo, rotation, sparse | Cells completed with each analytical method |
| terms | Diagnostic sum of the path and correction terms reported by those methods |

Clocks can be much larger than elapsed factory ticks. Each query has a two-million-block limit across all cells. A rejected analytical guard leaves the remaining methods available. Exceeding a hard bound throws a range error and preserves the input. The plan stores no finished answers between calls.

## SDK

* [Coordination, proof and limits](sdk/Coordination.md) covers guest reduction, event windows, common transitions and induction over intervals.
* [Quiet schedules](sdk/Bulk.md) and [one active lane](sdk/Solo.md) derive exact charges using clipped floor sums.
* [Rotation](sdk/Rotation.md) proves when continuously busy lanes can be evaluated separately.
* [Separated arrivals](sdk/Sparse.md) proves when the cursor cannot affect dispatch.
* [Validation](sdk/Validation.md), [native audit](sdk/Audit.md), [timing](sdk/Timing.md) and the [protocol](Protocol.md) specify the controls, holdout and release procedure.

Run `make test audit` for the fixed suites. With released evidence, `make replay` checks both manifests, rebuilds the cases and verifies the answers and statistics. Use `make measure` for new timings.
