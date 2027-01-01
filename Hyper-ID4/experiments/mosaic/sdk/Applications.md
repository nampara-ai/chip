# Mosaic control room

The control room runs two discrete event models. The factory moves work between stations and regulates intake. The grid schedules household and industrial demand against a shared feeder. Both use the same Mosaic compiler, event watches, edits and replay checks.

## Start locally

From the Mosaic directory, build Cadence and run Node 24.

```sh
make -C ../cadence native
node app/server.js
```

Open [the local control room](http://127.0.0.1:8787/). Supply a different port as the first argument or pass `0` for an available one. The server prints its address, binds to IPv4 loopback and serves all assets locally. Stop it with Ctrl+C.

Click **Play** for four ticks per update. **+1** advances a single tick. **Advance** accepts 1 to 4,096 ticks. Select a station to inspect it and edit the current state. **Find next** stops on the first matching event in the next 4,096 ticks. A miss advances through that entire interval. **Undo** restores the previous snapshot, including edits at the same tick.

## Compare a dispatch outage

1. On **Factory**, keep the default 120 ticks and press **Advance**. The dispatch station has shipped eight units.
2. Press **Fork**. With Dispatch selected, press **Fail** to stop service. Keep **Rejected** selected and press **Find next**. The dock rejects a scheduled arrival at tick 172. Assembly's rework gate closes and the governor enters Hold.
3. Press **Check replay**. The server runs the same search from tick 120 through the direct implementation. It compares the entire resulting state and the event, including the tied lane indices.
4. Press **Repair**, then **Advance** another 120 ticks. The new branch reaches tick 292.
5. Select **Original** in the branches table. Advance 172 ticks to compare the two branches at the same time.

| Branch at tick 292 | Dispatched | Waiting across all stations | Rejected across all stations |
| --- | ---: | ---: | ---: |
| Original | 21 | 11 | 11 |
| Fork with outage | 17 | 13 | 12 |

Cutting delivers each completed job into the parts lane at Assembly. Assembly delivers its output to Dispatch. Each station also receives local orders. A scheduled rejection at Assembly holds the sheet intake at Cutting. A scheduled rejection at Dispatch holds rework at Assembly. Each such rejection starts a 35-tick governor delay. A pulse restores both gates, samples the shipment digit and starts the next 64-tick interval.

## Follow demand shedding

Select **Grid** and keep Feeder selected. Press **Find next** with **Rejected** selected. At tick 366 a scheduled domestic arrival encounters a full queue. The industrial base load gate closes and Industry enters Shed. The meter counts the trip. Select Industry and find its next pulse. The first new industrial request occurs at tick 532. Repeated trips restart the 92-tick pause. Undo the search, fork and select **Start Running** to restore production early.

The household clock cycles through four phases. Each completion delivers a request to the domestic lane. The industrial clock delivers every 13 running ticks. The feeder serves one queued request every eight ticks in round-robin order. Every 120 ticks the meter copies service and trip digits into previous readings, clears the current readings and restores the industrial base load gate. Each digit wraps modulo 16. The full counters in the station and connection tables retain their exact values. This model counts discrete service requests for studying control policies. It omits electrical quantities, physical power flows and protection engineering.

## Event order and measurements

The station controls operate after the displayed tick. **Hold** and **Open** edit periodic local arrivals. **Fail** and **Repair** edit service. **Add 1** delivers directly to a lane. Both manual and wired deliveries bypass the local gate. A delivery to a full lane increments its rejection count.

Each tick samples scheduled events, then applies all matching connections in table order. One event can include several lanes and fires each matching connection once. Delivery actions take effect at that boundary and generate no further events there. The Rejected watch sees scheduled rejections. The total rejection count also includes overflow during explicit deliveries. A Buffer fills watch detects a scheduled rising edge.

The receipt shows event cuts for the latest interval and cumulative logical cell routine calls and ID4 clocks. Machine transitions have their own counters. Playback speed depends on the host and the browser. **Inspect complete state and program** exposes every state field, the latest hit and the source declaration. JSON represents BigInts as decimal strings.

The direct check covers the latest advance or search from its saved input. It shares the source declaration, snapshot, validation and edit rules with the accelerated path. It checks all terminal fields and the first hit. A successful check leaves prior intervals outside its scope.

## Session limits

Each application keeps an independent session in the current tab. Switching applications preserves both. **Restart** opens a fresh session for the selected application. Reloading starts a new workspace. Each session supports eight branches with up to 256 actions of undo per branch. Forks share prior snapshots and keep separate subsequent changes. Each branch stays at its own displayed tick. The server keeps the 16 most recently used sessions in memory. Restart an expired session or reload the page.

## Build larger models

```js
const {compile}=require("./web/mosaic.js");
const {factory,grid}=require("./app/scenarios.js");
for(const build of [factory,grid]){
  const {spec,labels}=build(4);
  const plan=compile(spec);
  const run=plan.advance(plan.initial(),1000n,{node:2,event:"blocked"});
  console.log(labels[2],run.hit,run.state.counts,run.work.cuts);
}
```

Each builder accepts 1 through 128 subsystems and defaults to one. Each subsystem occupies four consecutive node indices with its own connections. Lane phases vary by subsystem. The grid also varies the morning delay. The browser opens one subsystem per application. The builders return plain declarations and display metadata. All scheduling, queue updates and controller transitions run through the public compiler interface.

## Verify

```sh
node tests/app.js
python3 -B app/smoke.py /path/to/chromium
```

The Node tests cover both models, independent subsystems, direct agreement, watches, gate edits, failure, repair, branching, undo limits, malformed requests and HTTP operation. The optional browser check needs Python Playwright with Chromium. Omit the executable argument to use Playwright's installed browser. It exercises both applications at desktop and phone widths, verifies replay, switches between sessions and checks for page errors and horizontal overflow.
