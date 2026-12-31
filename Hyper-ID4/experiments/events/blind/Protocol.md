# Blind first-event campaign

This study fixes its generator, CPU model, protocol, data collector and engine before drawing one 256-bit seed. The implementer receives the realized programs after the freeze. The design deliberately samples processor behaviors known to the project. The draw gives a test of generalization within these families. Repeated layouts, repeated stops and both compiler configurations share underlying programs.

## Draw

For each recipe number from zero through fifteen, concatenate the raw seed and the unsigned two-byte big-endian recipe number. Interpret the SHA-256 digest as a big-endian integer and initialize CPython 3.12 Random. Two recipes per family generate eight families. The families cover conditional stores, two and four stage digit cascades, a saturating transient, coupled arithmetic and XOR, reconvergent paths, a data-dependent trap and arbitrary bytes. The generator varies register assignments, RAM addresses, register constants and initial states.

Place each recipe at zero, at a randomly selected interior address and near the address boundary. The last layout puts the first two loop-body instructions at 254 and 255 for structured recipes. Start each trajectory at the corresponding placement. Record the number of trajectories actually crossing from 255 to a low address. A moved image can expose a different path from reset, which can influence compiler planning. The byte family has a nominal header unaffiliated with any actual loop. The 48 images stay in the denominator, including duplicate images in this draw, generation failures and traps. Duplicate detection compares the complete 256 bytes. No earlier catalog comparison is implied.

## Witnesses

For each placement, run the standalone ID4-3G Python interpreter for a seed-selected 6,144 through 8,191 clocks. At each step bind the fetched instruction byte to the resulting state. An integer encoding of the entire observed pair permits comparisons with each masked watch. The first positive step matching any watch wins, including a hit exactly at the supplied limit. The result contains all matching watch bits. Zero budget returns the initial state and no hit.

Compile three watch sets separately. The first duplicates an exact witness from the penultimate step, using 64 copies for every sixth image and two copies otherwise. Repetitions can yield an earlier first hit. The second combines the witness with a randomized mask including don't-care value bits, an opcode predicate and a random condition. The third uses an empty set or a random exact watch. Retain any accidental hits. No engine output enters witness selection.

Check zero, one, halfway to the first hit or limit, adjacent budgets, full length, split calls and post-hit resumption when applicable. Repeat with a changed register bit from the first observed header visit or the first step, changed RAM halfway through and eight arbitrary states with arbitrary program counters. Compare all 92 state bits, first time, and all hit bits. The elapsed count must equal certified clocks plus ordinary clocks. Require zero blocks exactly when certification is zero, with at most one credited block per certified clock. Preserve every raw input, witness and successful clock ledger. The C driver receives the ROM, watches, initial states and limits. Expected states stay in Python.

The comparator must reject every isolated bit flip in the returned state, elapsed count and hit mask of each constructed correct scalar record, plus low-bit changes in each ledger field. Two intentionally wrong observation models pair the fetched byte with the previous state and pair the post-state with the following byte respectively. Report how many exact witness trials distinguish each mutation by first time or hit mask. Each mutation must be detected at least once in the campaign. These controls test instrumentation sensitivity.

## Coverage and failure rules

Use GCC at O3 and a second build at O1 with undefined behavior checks and immediate termination. Compare deterministic ledgers and planner metadata across builds. A timeout of 30 seconds per image per configuration, compiler failure, disagreement, metadata failure or incorrect query fails the campaign. Preserve the failing case and diagnostics. A correction to the engine requires a fresh freeze and draw with retained earlier evidence.

Report positive plan levels, any actual certified work, and credited clock totals independently of correctness. The primary per-image coverage counts for each watch set refer to the first longest query from the original starting state. All-query totals count repeated intervals. Failed images contribute zero successes and remain in the offered count. The Python step total counts trace generation once per trajectory. Timing plays no role in correctness or speed claims.

## Replay

From the Hyper-ID4 directory with GCC, CPython 3.12 and GNU sha256sum, pass the recorded 64 lowercase hexadecimal digits and a new output path.

```sh
python3 -B experiments/events/blind/campaign.py "$SEED" "$OUT"
```

The harness verifies experiments/events/FROZEN.sha256 before generation and after the two runs. The transcript records its digest, seed, all inputs and summaries. For each successful plan the metadata fields are levels, nodes, header and bytes. Each ledger entry stores certified clocks, scalar clocks and block count in query order. State vectors list RAM, packed registers, program counter and flags. Watches append the instruction byte to these fields, with mask before value. Each expected result appends time and hit mask to the state.
