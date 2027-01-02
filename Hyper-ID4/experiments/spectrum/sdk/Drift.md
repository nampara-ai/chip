# Drifting controller replay

Spectrum reuses the twelve control graphs from the [Axis transfer panel](../../axis/transfer/Protocol.md). The historical key and outcomes were public during development. This replay measures regression coverage on those graphs. Each graph retains the original snapshot and adds one tick to the final delay of controller 2. The driver checks the resulting input digest against the [archived ledger](../../axis/evidence/transfer.json) and checks that Axis recorded a tape limit refusal for each control.

## Replay

From the Spectrum directory with the native worker built, run

```sh
(cd ../axis && sha256sum --quiet -c TRANSFER.sha256)
cd ../axis/transfer
{ sed '/^const cases=/,$d' check.js; cat ../../spectrum/lab/drift.js; } | node - "$(cat ../evidence/TRANSFER_SEED)"
```

This loads the frozen generator and literal interpreter, then runs the [drift driver](../lab/drift.js). The literal argument `development` also works for local checks. After the freeze, use the Spectrum primary key to draw a second panel. The archived input comparison applies to the historical draw.

## Independent reference

Let L denote the duration of the five receiver rows. The wire with stride d, starting lap s and selected offset a delivers first at sC + a and every dC ticks thereafter. C is L + 1 for the changed source and L for each other source. The changed wire visits all L tick residues because its stride is prime and exceeds L. Each arrival acts on the register held at the shared port after any simultaneous row completion. The row containing residue zero is row zero.

The reference reads the generator's logical equations. On even indices it follows each register separately. On odd indices it follows register zero and four pairs consisting of register zero and one follower. The paired calculation retains the old driver value for each simultaneous update. Each copy of the driver must agree at the requested time.

Each trajectory spans the least common multiple of L and its relevant delivery spacings. This includes the changed wire in every trajectory. The reference enumerates those arrivals in a half-open span, assigns each to its logical register and combines XOR masks within each row. It saves the actual state before each lap's deliveries and executes all five hidden row equations in order. Span boundaries restore the timing phases. A repeated boundary state therefore determines the future trajectory. There are at most 16 possible boundary states for a single register and 256 for a pair.

For a distant deadline the reference reduces the complete span count by the observed cycle after its lead, retrieves the stored lap entry and applies commands through the final partial lap. The generator's encoder reconstructs physical digits in the final frame. Each machine's own row durations supply its phase, age, rounds and pulses. Each wire's first selected delivery and spacing supply its count. All calculations retain the starting totals. BigInt arithmetic covers the deadline and cumulative counters.

## Checks

The driver requires a Frames admission with the exact joint timing period and L + 4 delivery labels. It imports the proof through `verifyFeedback` and requires rejection after a one-bit change to a root table. Each result checks the full state, the watch hit and preservation of the inputs.

| Historical requests | Count | Comparison |
| --- | ---: | --- |
| Bounded | 867 | Literal interpreter against the reference, then runner, imported proof, automatic dispatch and native execution |
| Native cycle checkpoints | 133 | Native execution against the reference through one tick past each projected recurrence, split at four million ticks per call |
| Giant | 987 | Runner, imported proof and automatic dispatch against the reference, all using the feedback route |

Bounded queries include the eight original requests, with two pulse watches, and each tick immediately before, at and after the first L deliveries from controller 2. The interpreter advances between successive sorted deadlines. Native cycle checks start from the original snapshot and cover 351,022,444 ticks across the twelve graphs with zero skips.

For the original large lap multiplier H, giant queries check the three ticks surrounding delivery H of every wire, numbering deliveries from zero. They also cover H through H + L − 1 of controller 2 and the boundary at H times the joint timing period. Duplicate deadlines count once.

The historical ledger has 6,562 engine comparisons. This count includes the native cycle checkpoints and excludes the separate literal cross-checks. Each successful case hashes ordered query, state, hit and route digests. It records the input and proof digests, trajectory spans, lead and cycle lengths, and receiver size. The single JSON line retains the first error for each failing graph and the digest of the key and ordered cases. Any case failure sets a nonzero exit status.
