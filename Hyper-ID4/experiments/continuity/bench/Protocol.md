# Continuity automatic timing protocol

[Inputs](panel.py) · [Measurement](run.js) · [Python score](score.py) · [Independent score check](review.js)

## Questions and boundaries

The primary comparison is Prism auto time divided by Continuity auto time over the original 40 episodes, using the sum of the per-episode medians of total host nanoseconds. Report the additional 16 episodes and the combined panel separately. Ratios above one favor Continuity. Record the cold and reuse windows, individual paired observations, typical episode, total time, routing and correctness. Every plan asks for auto selection with 24 anticipated uses. The processor has access to the incoming state and query, board and reuse hint. The laboratory holds the episode labels, expected results, parameter lists and edits.

All sixteen programs are known development cases on one quiet device. They cover useful cases accepted by both implementations. The comparison estimates host cost on this schedule. Program discovery from reset, early publication, refusal rates, memory consumption, physical frequency and transfer to unseen ROMs require separate evidence.

## Workloads

Reuse all 40 episodes from the [Prism generator](../../prism/bench/panels.py). These cover independent stages and a one-way dependency from a resetting digit to an earlier additive digit. The [original protocol](../../prism/bench/PROTOCOL.md) specifies their horizons, exact checks and edits. This run uses the default automatic selectors in both systems. Both engines get each new input from their own preceding reply on the whole-return tracks. Clock tracks edit the preceding input.

The extension adds eight 16-byte loops, with randomly placed active RAM digits X and Y, arbitrary surrounding ROM bytes, varied entry PC, and both ordinary and wrapping control flow. A forward jump and backward trampolines link the blocks. Each loop performs two register additions and two conditional deliveries. Each arithmetic carry bypasses one clock. Every request starts at entry. The return is described by the following arithmetic, with digit arithmetic reduced modulo sixteen.

1. Advance X by p. When the masked result has all selected bits clear, deliver b to Y by addition and increment the first delivery count.
2. Advance this resulting Y by q. When its selected bits are clear, update the earlier X with d by addition or XOR and increment the second count.
3. Charge sixteen clocks less the two **instruction** carries. Wire addition wraps independently. The second addition supplies the low register and all four condition flags. The arithmetic checker computes signed overflow independently.

Both digits affect each other. The additive steps and controlled deliveries are invertible on digit pairs. The generator checks the permutation on all 256 pairs. Eight parameter tuples were selected during development for nontrivial periods, variable costs and both active and inactive deliveries in each direction. Each reference path must display both kinds of delivery, variation in return length, and a period from 16 through 256 after at most one transient return. Compare state, counts and elapsed clocks using the two-digit rule at every boundary visited while profiling the scalar path. As in [Prism](../../prism/lab/study.py), the reference interpreter steps the ROM to a full-state repeat, translates full laps using integer arithmetic and executes the remaining clocks. The earlier Dispatch oracle independently checks the first 47 ticks.

Each new loop has two episodes. Before request i, numbered from zero, toggle bit floor(i/2) modulo four of alternating X and Y. The ordinary track asks for 96 + 31i clocks from the edited previous input. The distant track asks for 2^80 + 37 returns and edits the previous reply. Both engines generate these edits independently of the Python input stream. Check every starting state and result, including counts, hits, flags, registers, RAM, program counter, elapsed guest clocks, partial clocks and completed returns. Require explicit completion on Continuity and exact accounting of direct and folded ticks for both engines. Any refusal, return mismatch or missing measurement invalidates the run.

## Timing and interpretation

Use one warmed Node 24 process pinned to one logical CPU with OMP_NUM_THREADS=1. Each trial starts fresh plans. The timer includes compilation, caller edits, queries and reply delivery. Loading modules, parsing the board, preparing the fixed budgets, checking references and hashing results occur outside the timer. Take monotonic timestamps immediately before plan construction, after construction, after the first reply and after the last reply. The cumulative cold time includes all setup through the first reply. Reuse covers the remaining 23 calls. Total covers all 24 calls. Each window is summarized separately.

Sort episodes by a digest of the trial and episode label. Alternate AB and BA within each episode, starting with the parity of a digest of the label. One warm-up block precedes six scored blocks, with each method in each position three times. Keep all 784 episode observations, comprising 18,816 replies, of which 16,128 contribute to the score. The checker reconstructs the schedule and every answer digest. The work record stores actual mode and directly executed guest ticks per query for one pass. Require exact reproducibility of these records and semantic digests across repeats. Neither timing variation nor which method wins affects validation.

For each group the score reports three summaries.

* Samples compare the raw same-trial, same-episode times and include all six measured pairs per episode. The ratio divides their total times.
* Episodes compare each method's within-episode median. The ratio divides sums of those medians. The wins count uses these separate medians.
* Paired wins count episodes with a median of the six same-trial ratios strictly above one. Paired median takes the median across those episode ratios. Exact ties are reported separately.

These definitions can yield different win counts. Several episodes share each program. Measurements also share a host, process and deterministic schedule. Treat the scores as descriptive. Raw rows and validation hashes support arithmetic replay. The measuring host remains part of the trust boundary.

## Run and verify

Use Linux, taskset, Node 24, GNU Make and Python 3.10 or newer. Run from this directory.

* Before freezing, run `make dev` to exercise synthetic timestamps, the answer comparator and both score implementations. The synthetic ratio must equal 0.5 on every grouping and window.
* After freezing, run `make race CPU=3` on an available logical CPU with no other heavy verification jobs. Copy ledger.json and summary.json from the chip build directory under continuity/bench to this directory to retain a complete run.
* Run `make check` to rebuild the panel, execute both selectors without measuring, replay semantic digests and work, and reproduce the retained score byte for byte.

The JavaScript replay challenges the result comparator with 1,400 altered replies. Python checks expected answer digests, ordering, positions, arithmetic, and seven deliberately damaged ledger variants. A separate JavaScript calculation verifies all window statistics and rejects five corrupted scores. Controls check the instruments on those edits. The original arithmetic comparisons and scalar references supply the semantic evidence.
