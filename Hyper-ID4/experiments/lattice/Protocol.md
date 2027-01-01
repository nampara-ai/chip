# Lattice release protocol

The starting point is [frozen Helix](https://github.com/nampara-ai/chip/commit/9a8ad7d21d050b4c1cc22096f2e0071423a5e470), tree 237cc5989c24c305acf4f9e02c83058e8c181f48. Keep all earlier sources and ledgers intact.

1. Run the full parent release replay. Develop on public tests, known parent draws and the literal key development. Run `make test` and the [new campaign](sdk/Campaign.md) on the development key. Treat every known case as development evidence. Timing never decides correctness.
2. Publish the implementation, generators, references, score calculation, tests, protocols and SDK under FROZEN.sha256. Verify the Git tree and published manifest before any new draw.
3. Draw 16 fresh bytes from the operating system, encoded as lowercase hex in evidence/SEED. The case families are known to the compiler developers. Preserve the first draw, all declines, all failures and the losing timings. A repair to semantics requires a new freeze and new evidence.
4. Run the [timing protocol](sdk/Timing.md) three times sequentially, in separate processes, with one OpenMP thread on the same pinned logical CPU and no other concurrent lab runs. The first measurement is primary. The two repeats reuse the same seed. Keep all raw nanoseconds. Record automatic, explicit, changed-origin and cache-disabled results separately.
5. Run the correctness draw and review the measurements. A separate evaluator may design an additional workload family after this implementation freeze using public SDK material. Publish that panel and its scoring criteria before a second independent seed. Publish every row and check a clean archive.

## Known controls

[history.js](lab/history.js) runs the original Helix generator, literal simulator, reference projectors and exercise procedure with the Lattice import. Require all 96 cases to compile under default limits and all original answer digests to agree. The 48 earlier independent relay cases must reproduce their entire stored ledger. Run Helix's selector parity function including sorter cells and composed plans. Development exposed a premature read of a cell pulse total while preparing residues. The implementation now treats every unit-divisor residue as zero and rejects the unsupported cell law cleanly.

For each prior mesh refusal take the control return from the published [Helix diagnostic](../helix/review/Phases.md). Verify it by literal execution including ages, rows, selector compatibility and equal increments over two full periods. Then advance the whole mesh one literal control period at a time and look for a duplicate complete digit vector separately for each machine. Since delivered actions depend on the checked schedule and each row reads its own digits, equality at that boundary forces an identical continuation for that machine. Stop at 128 distinct local vectors if no return is found and fail the test. Reduce the requested number of periods by each local return, construct the exact cumulative increments, then run a literal suffix. Compare the explicit, reimported and automatic answers. Also check the ticks immediately before, at and after both control boundaries.

## Adversarial instruments

The [receiver tests](tests/receivers.js) check phases, ties, empty suffixes, edits, silent watches, sparse deliveries, compressed interval boundaries, a nearly billion-tick divisor and the maximum deadline. [Split tests](tests/split.js) exercise independent full-orbit calculations, every binary three-by-three coefficient matrix, sharp nonlinear examples and a dense full-rank regression. [Policy tests](tests/policy.js) cover all scalar combinations of multiplier and XOR mask in a fixed three-step schedule, reuse with translated counts, watches, mutations of returned data, failed builds, capacity and deep acyclic execution.

[sensitivity.py](tests/sensitivity.py) runs controls, then twenty-two separate source mutations on disposable copies, then the same controls. Each variant must change exactly one intended source location. A passing mutant, unrelated exception, syntax error, timeout or changed control output fails the audit. Assertion failures and explicitly identified runtime consistency errors are distinguished. These tests address selected faults. They cannot certify the whole implementation. The [timing audit](sdk/Timing.md) challenges the ledgers separately.

## Replay

From this directory, `make parent` exercises the predecessor. Use `make replay` for the frozen scripts and evidence checks. `make measure CPU=3` writes fresh elapsed samples to the build directory. Select a CPU available to your process. Additional release checks appear in the accompanying results.
