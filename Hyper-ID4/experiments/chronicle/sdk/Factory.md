# Parcel sorting cell

Open [the local interactive simulator](../app/index.html) in a modern browser with BigInt and structuredClone. Alternatively, build a standalone HTML file from the Chronicle directory. It works offline. The readouts report process ticks. The factory runs as a process model using Chronicle clocks, telemetry and persistent history. It uses JavaScript directly. It makes no claim about instruction throughput or electrical behavior.

## One experiment

The cell opens at tick 2,800. Press **Find next** with **Buffer fills** selected. The first full crossing in this configuration occurs at tick 3,719 on lane A. Step back one tick with **−1**, then choose **Fork here**. Hold Feed A on the new branch and advance an hour. The comparison at tick 363,718 shows both histories.

| Timeline | Shipped | Buffered | Rejected |
|---|---:|---:|---:|
| Original | 4,040 | 12 | 796 |
| Feed A held at 3,718 | 2,848 | 0 | 0 |

The interruption suppresses arrivals. The simulation charges rejected arrivals separately from work withheld by the operator. Closing a gate can decrease both rejections and shipments. The check matters because rejection count alone makes a completely idle factory appear ideal.

The timeline slider covers visited ticks with at most ten thousand intervals. The clock input and single steps provide exact positioning. The player advances at 100 simulated ticks per second multiplied by the selected speed and pauses when hidden. **Check replay** compares the active state against an event schedule over a suffix of at most 360,000 ticks. Its starting checkpoint comes from the active timeline including any edits there. Every subsequent edit is replayed in order. History stays in memory for this page session. Editing before the furthest visited tick makes a branch automatically.

The drawing uses solid cartons for occupied slots. Faint cartons and moving chevrons visualize drive phase. The displayed turn identifies the first lane examined at the next dispatch. A drive can pulse while its gate is closed.

## Program interface

Run these commands in the Chronicle directory.

```sh
node app/bundle.js /tmp/Chronicle-Factory.html
node tests/factory.js
node lab/factory.js
```

Both test and measurement commands accept an optional unsigned 32-bit decimal seed. Omit the seed for the development panel. Browser checks are optional and require Python Playwright with Chromium. Supply a Chromium executable as the second argument if needed.

```sh
python3 app/smoke.py /tmp/Chronicle-Factory.html
```

A separate simulation can use the same engine. Each cell owns one packer, one arbitration cursor, one four-bit signal and one through sixteen lanes. Cells have independent clocks and share a request deadline. Contention occurs among the lanes of a cell.

```js
const F=require("./app/factory.js");
const line=F.create([{
  period:9,phase:1,
  lanes:[{period:13,phase:4,capacity:3},{period:17,capacity:7}]
}]);
const a=line.history();
const target=line.advance(a.at(0n),360000n,{cell:0,event:"full"});
if(target.hit){
  const t=target.hit.t-1n;
  const b=a.fork(t);
  b.edit(t,{cell:0,lane:target.hit.lanes[0],enabled:false});
  const deadline=t+360000n;
  console.log(a.at(deadline),b.at(deadline));
}
```

`F.demo(n)` supplies one to 512 cells. `F.create(spec, options)` accepts the same range of cells. Pass safe integer periods from 1 to one billion, phases in the half-open interval from zero to period, and capacities from 1 through 65,535. The optional phase defaults to zero. The event routing hint `options.eventBudget` is an integer from zero through two million. The default is 1,024 event opportunities, a tunable short-run price heuristic selected during development. It has no authority over the returned state.

`initial()` returns a state with absolute BigInt time `t` and an array `cells`. Each element contains lane occupancies `q`, booleans `enabled`, BigInt arrays `shipped` and `blocked`, the next arbitration index `turn`, packer gate `packing`, BigInt idle-pulse count `idle` and nibble `bus`. Inputs are validated and copied by value, including arrays shared by a caller across cells.

`advance(s,delta,watch)` requests a nonnegative BigInt duration. The optional watch selects one cell and one event from `full`, `blocked` and `shipped`. The result has `state`, `hit` and `work`. The first matching tick ends the whole request after all effects of that tick. The receipt includes all matching lane indices. A zero-duration query observes no new events. The other cells use the same endpoint as the watched cell. The UI searches at most one simulated day per event request, respecting recorded interventions. An unsuccessful search leaves the displayed clock alone.

`edit(s,{cell,lane,enabled})` sets one feed gate after the current tick. Omit `lane` to set the packer gate. Edits leave oscillator phases unchanged. `history()` creates a persistent record with `at`, `edit`, `checkpoint`, `entries` and `fork`. A fork includes all recorded changes through the selected clock. A subsequent operator action at the same tick follows the earlier actions.

## Tick semantics

At tick $t$ a clock of period $p$ and phase $h$ pulses if $(t+h)\bmod p=0$. The first tick after reset is one. An enabled packer examines the opening queues in circular order starting at the cursor. On its pulse it ships one parcel from the first nonempty lane and moves the cursor to that lane's successor. A missed opportunity increments the idle count and preserves priority. Closing the packer suppresses the opportunity.

Each enabled feed pulse then attempts one admission. An arrival to a full queue increments its rejection count. A full watch fires when a lane starts the tick below capacity and finishes at capacity. A departure and immediate refill of a previously full queue leaves the full predicate unchanged. A rejected arrival and a successful shipment in different lanes can occur on the same tick.

The telemetry nibble receives XOR with eight for every raw packer pulse and addition of $2i+1$ modulo sixteen for every raw feed pulse on lane $i$, indexed from zero. Signals include pulses on closed gates. XOR with eight equals addition of eight modulo sixteen on a nibble. Thus these effects commute on the endpoint. The controller does not read telemetry. The projection advances it independently through the clock fabric, including at an early watch. The host reference counts those raw pulses arithmetically. The scalar implementation issues each update on its actual tick.

## Why the reductions hold

For an absolute interval $(a,b]$ let $R_i(t)$ count lane $i$ pulses through $t$. In a region with no dispatch, the enabled arrivals equal $m_i=R_i(b)-R_i(a)$. Given initial occupancy $q_i$ and capacity $K_i$, the accepted count equals $\min(m_i,K_i-q_i)$. The remaining arrivals are rejected. This follows by induction because occupancy increases by one on every available slot. A gate change ends the induction region.

On an open lane with $k$ available slots, the first rejection occurs at pulse $R_i(a)+k+1$. When $k>0$, filling occurs at pulse $R_i(a)+k$. Use the fabric's pulse selector, then take the earliest applicable answer and all lane ties. For the interval starting on a dispatch, evaluate its release first and exclude a same-tick refill from the full watch if the lane opened full. A shipment watch still applies all admissions on that tick. This is the explicit `project` algorithm.

Take the least common multiple of the packer period and the currently enabled feed periods. It is local to one cell. At two boundaries with identical phase modulo this period, queue vector and turn, the schedule of gated pulses and arbitration decisions repeats. The complete gate vector is fixed throughout one query. Induction gives identical future occupancy and priority sequences and equal additive increments to every shipment, rejection and idle counter. The independent signal is evaluated over its whole actual span. A repetition admitted while seeking a watch has already been checked over one full traversed copy for absence of that event.

For longer quiet requests, `advance` constructs an epoch from that common period. It counts admissions strictly before the first dispatch, in each half-open interval from a dispatch through the tick before the next dispatch, and through the final tick. All epoch starts have identical oscillator phases. One epoch therefore has a fixed list of admissions between service opportunities. Its only evolving control inputs are the occupancies and arbitration cursor. Check these values at epoch boundaries, reuse a proved repetition, then finish any residual horizon by projection. Relative admission arithmetic in this route is restricted to safe integer bounds. Absolute clocks and cumulative counters use BigInt throughout.

## Costs, comparison and limits

`reference` merges ordered events using exact relative Number offsets and skips quiet ticks. It supports durations through Number.MAX_SAFE_INTEGER minus one billion, including a BigInt start clock. `scalar` computes every tick. `project` executes the count and select algorithm. `advance` routes each cell independently, including use of the same host event routine on eligible short requests. A short route can pay the routing overhead and lose. A command with a watch uses projection on the watched cell. The dry timing panel compares automatic execution with the host event implementation on the same states and inputs, including all gate edits. The full per-tick oracle independently checks small cases.

The combined work limit is two million blocks per request. A block can be an event tick, dispatch slot, feed interval or scalar tick depending on route. A block count is a route-specific diagnostic. The epoch table is limited to 65,536 lane-slot products before the extra tail row, and recurrence discovery retains at most 8,192 controller records per cell per pass. Long unresolved requests may throw RangeError without committing an endpoint. `work.repeatedCellTicks` sums the spans advanced using witnessed recurrences across cells. It can exceed elapsed wall-clock ticks when multiple cells recur. The diagnostic excludes setup costs and other analytically counted spans.

`tests/factory.js` changes clock periods, phases, capacities, topology, turn, occupancy, counters, gate state and interventions. It checks all observable fields, conservation of arrivals and service opportunities, split requests, watch predecessors, independent branches and very wide deadlines. It includes shared-reference inputs and extra epochs with large offsets. These draws come from the documented family. The desktop and mobile smoke test covers the published example, event seeking, manual and automatic forks, playback, replay and large exact clock entry.

`lab/factory.js` runs paired episodes in a warm Node process, with two discarded warmups and eight measured pairs per panel, alternating which implementation goes first. Each episode includes creation, initialization, query execution, edits and retaining state after each query. Program generation and state assertions occur outside the timer. It records all timings, routing decisions and the median paired host-to-automatic time ratio. A value greater than one favors automatic execution. Sizes are one, four, sixteen and sixty-four cells. The interaction panels split one hour among one, eight, twenty-four, 128 or 512 requests. An additional irregular-rate panel and a one-day deadline expose different cost regimes. Results concern this process simulation on the measured host.
