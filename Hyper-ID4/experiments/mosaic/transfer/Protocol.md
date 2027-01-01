# Batch handoff transfer check

The evaluator designed this family after the compiler freeze at `5608f9e`, using the Mosaic README and SDK contracts. The evaluator worked separately from the compiler author and used the public entry point in `web/mosaic.js`. The development seed is `development`.

From the Mosaic directory with the native prerequisites built, run the following command.

```sh
node transfer/check.js --seed development
```

For a held-out run, freeze the evaluator and this protocol before drawing a fresh seed. Record the seed, both revisions, exit status and JSON output. Use the same command with that seed. Any mismatch, refusal or uncaught error fails the run. The first failure prints the seed, zero-based case index and generated input on standard error. Keep failures in the record. A new evaluator revision needs a fresh draw for another held-out run.

## Inputs

Each seed fixes 48 graphs. For case i, successive SHA-256 digests of the UTF-8 JSON arrays `[seed,i,nonce]` supply bytes, starting with nonce zero. Rejection sampling gives each bounded choice equal weight. Fisher-Yates shuffles node addresses and declaration order. Each case has its own byte stream.

Three to six stations pass a batch around a ring. Each station has an idle row and two active stages lasting one to four and one to five ticks. The final stage emits a pulse, returns to idle and starts the next station. A separate collector fires every tick. Its self-add and the completing station's write to the same digit always tie at handoff. Wire order determines the effect. Divided pulses send fees to the collector and write back to the stations, with divisor two through four and per-wire phases. The first two payload digits evolve under independently drawn affine rows modulo sixteen.

## Decisions and evidence

An independent JavaScript loop implements reset, edits, synchronous row updates, pulse selection, ordered writes and inclusive watch stops. Each bounded query compares every state field and the hit record with `direct`, `advance` and `product.advance`. It also checks input preservation. Each graph has nine such queries, including a miss immediately before a handoff and a hit exactly at it.

At a later handoff an external collector edit follows tied writes. An observation from the preceding tick must stop before that edit. A fork shares the edited prefix. The fork skips the next station's first stage and changes a second collector digit. The watched handoff must move earlier by exactly the skipped delay. A watch miss through the fork tick includes all edits. Full snapshots and two local projections check both histories after the split.

Three independent checks apply to the accounting.

* Exactly one station is active. On the original schedule, station i emits once per lap at its cumulative completion offset. Its pulse count through t is the number of full laps plus one when the remainder reaches that offset.
* For every wire the selected count equals the floor of the sum of the source pulse count and phase divided by its divisor.
* The collector emits once per tick. Its third digit equals its per-tick fee times elapsed ticks plus the sum of all selected incoming fees, reduced modulo sixteen.

For each graph the product advances through `lap * divisor * (2^192 + 17)` ticks. The accounting checks cover this prefix. A bounded suffix from that state runs through the literal loop and all three public routes. A single product call from the original start must give the same full endpoint. Evidence for the first two payload digits of the huge prefix comes from split agreement. Independent tick replay covers the bounded intervals.

Success produces one JSON line. The counts cover 432 queries per bounded route, 96 additional product calls, 192 bounded watch hits, 48 bounded misses, 48 forks, 192 edits and 384 history checks. Station and wire counts depend on the seed. The graph digest covers each graph and its query parameters. The result digest covers each bounded reference observation in order. Both use newline-terminated compact JSON with BigInts encoded as decimal strings ending in `n`. This check covers timed machines and makes no timing measurements.
