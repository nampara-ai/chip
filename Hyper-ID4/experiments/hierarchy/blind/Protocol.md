# Adaptive first-event holdout

A separate generator author writes this design and collector before the draw. The parent freezes them together with the engine and the independent model. After the freeze, take one random 256-bit seed, keep it in SEED and retain every case. The generator author has access to the runtime interface and statistics. The engine author can read this sampling design. This is a procedural holdout with independent reference answers. The observations within each recipe are correlated.

## Sampling

Concatenate the seed bytes with each recipe index from zero through eleven as two big-endian bytes. Use the SHA-256 digest interpreted as a big-endian integer to initialize CPython 3.12 Random. Each adjacent pair of recipes uses one family, in order of ascending counters, descending counters, reload counters, feedback with a duplicate write, a countdown ending in a stall and unrestricted bytes. The generator randomizes registers, RAM lanes, setup, initialization and background bytes.

For each recipe rotate the 256-byte image to three placements. The first starts at zero, the next at an interior address, and the last places the first two nominal loop instructions at 254 and 255. Record actual crossings from 255 to a low address on the initial trace. Unrestricted bytes have no required loop structure. Each trajectory begins at the chosen origin with the same data. Keep all 36 images in the denominator. Duplicates or generation failures count as failures.

## Oracle

The Python ID4-3G interpreter executes a trace of 6,000 to 7,999 clocks. It separately executes 583 clocks after a register edit at the nominal entry, 903 clocks after RAM and flag edits halfway to the primary event, and 321 clocks from a random 92-bit state. The generator pairs the fetched byte with each resulting state. A masked comparison on a single packed 100-bit word identifies the earliest positive match and all simultaneous hits. Deadline zero leaves the initial state unchanged.

The main partial watch selects all bits of three sampled RAM digits, a random register mask, the low seven PC bits, flags mask five and the opcode class. Its target is the last store through the penultimate two-clock boundary, or the instruction at that boundary when no store exists. The first six recipes use at least three digits with radix thirteen or greater, a unique masked post-PC per store site and a return cost of at least five clocks. Each store site recurs at a distinct low-digit coordinate until wrap. Their eighteen primary hits must occur at or beyond clock 5,000. Other families may reach the condition early. Keep every first occurrence.

Thirty jobs share one runtime per image and profile. They exercise unhinted use, forecast reuse, masked-out value changes, adjacent deadlines, a changed target, restoration, reordering, duplicated predicates, a wildcard, absent opcodes, empty watches, interior entry, resumption, bounded calls, zero allowances, state edits, arbitrary PC and four randomized mask changes followed by an earlier target. Every sixth image has a 64-way tie. The same job list runs under four policies and capacity choices.

* Auto and compose each have 65,536 nodes and four watch slots.
* Step uses the scalar policy, one node and one slot.
* Scarce requests composition, cycling one, 127 and 4,096 nodes by recipe. The slot count alternates between one and two after each group of three recipes.

For each bounded response that pauses quietly before its deadline, resume once from its returned state with unlimited actions. Require an exact prefix state at its charged clock, the earliest match or a quiet prefix, and the full oracle endpoint and mask upon completion. The sum of certified and scalar clocks must equal elapsed clocks. An incomplete quiet prefix must spend its entire action allowance on accepted blocks and scalar instructions. Step and one-node profiles must earn zero certification. Check cumulative statistics, call counts including resumes, node capacity and the relation between credited calls and observed blocks. Every returned field and all 64 hit bits must agree with the independent trace at the reported time.

## Negative controls and evidence

Start with a correct scalar ledger for each job. Flip one low bit separately in every state, timing, mask and work field of the prefix and continuation. Require rejection of each damaged record. Also count primary outcomes changed by substituting a stale target, sampling the previous state and retaining the previous bit order when two competing watches exchange positions. Each fault must change at least one outcome.

Build the collector at GCC O3 and at O1 with undefined behavior instrumentation and immediate failure. Replay identical jobs and require identical output including all deterministic work counts. A 60-second subprocess guard per image and profile detects stalled work. Failures stay in the results. No speed threshold determines correctness. Any corrected engine requires a new freeze and fresh campaign.

Run from Hyper-ID4 with Python 3.12, GCC and GNU sha256sum. Supply a new output path.

```sh
python3 -B experiments/hierarchy/blind/campaign.py "$(cat experiments/hierarchy/blind/SEED)" build/repeated-draw
```

The collector verifies experiments/hierarchy/FROZEN.sha256 before and after the campaign. The draw record binds the manifest digest and seed. Cases store the full image, masks, jobs, capacities and independently generated answers. Each state lists RAM, registers, PC and flags. Watches append opcode to both mask and value. The two build transcripts list one row per job in input order. Each row starts with two nine-field groups, one per prefix and continuation. Each group stores state, elapsed clocks, hits, certified clocks, scalar clocks and blocks. An absent continuation is nine zeros. The final thirteen fields are cumulative runtime statistics in the order given by STATS in campaign.py. Interpret these as integers throughout.

Summary counts group by profile and job. A hit or tie counts once per completed job. A credited job uses at least one block in either call. A positive ordinary-only job has zero certified clocks. Forecast and repeat jobs revisit the same guest intervals. Build work, allocation, reuse and evictions have separate counters. These counts measure coverage and cache behavior. Host speed requires separate timings.
