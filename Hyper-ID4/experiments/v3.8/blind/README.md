# Fresh post-freeze ROMs

The [frozen processor](https://github.com/nampara-ai/chip/commit/16f19aef56c14281d40a1a21c8fe32b9380f7858) ran all 48 new images in release and instrumented builds. At 1,000,000,007 clocks the native and exact engines both matched every complete reference state. The exact engine claimed positive analytical credit on 46 images. It used indexed credit on 43.

The [protocol](Protocol.md) fixed 48 candidate slots before the draw. Its [seed and manifest record](results/draw.json) identifies the draw. All images were unique against 186 prior normalized byte strings and each other. There were zero generation failures, retries or replacements. The 48 images represent 24 recipes. Eight recipes use four address layouts apiece. These matched groups support within-program layout checks. Counting the images as independent samples would overstate the evidence.

## Index use and fallback

The billion-clock trial requested maximum expected reuse. Each index count below requires the matching exported plan, a materialized index and analytical credit exceeding packed edge work.

| Stratum | Images | Complete state matches | Subspace | Component | Other analytical | Ordinary execution |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Single full-period, four layouts | 16 | 16 | 16 | 0 | 0 | 0 |
| Paired full-period, four layouts | 16 | 16 | 0 | 16 | 0 | 0 |
| Exploratory | 16 | 16 | 0 | 11 | 3 | 2 |
| Total | 48 | 48 | 16 | 27 | 3 | 2 |

All eight matched recipes qualified in each layout. The layouts include negative return jumps, positive-only jumps over the address boundary, fallthrough from address 255 and a rotated loop body spanning the boundary. Matched single-core periods reached 4,294,967,295 returns. Matched paired periods ranged from 65,535 to 2,147,385,345 returns. The compiler receives ROM bytes. The generator metadata and oracle inputs remain outside the compiler.

The exploratory cases include the following outcomes.

* Eleven component indexes covered one odd-width recurrence, four unconstrained masks, two rotations, two singular maps and two equal-width pairs. A component result can use a single periodic part. The singular case `fresh40` had a one-return transient and a 4,681-return periodic part.
* Both fixed-price controls used affine evaluation. The 16-bit nonlinear case `fresh42` used a controller.
* `fresh33` and `fresh43` ran without analytical credit. The former uses 19 active bits in five nibbles. A post-run check of `stream_extract` at its header returned 20 projected bits. The 524,287-return seed orbit occupies a proper subset. That period is prime, so every factor pair exceeds the 262,144 cap in at least one dimension. The latter has nonlinear feedback on 20 bits. Its header fails linear stream extraction and has no alternate analytical plan.

## Policy and stopping points

The same one-million-clock stop was tested twice. The first call used the default policy, then the harness set a maximum reuse hint and ran the billion-clock trial, distant checks and edited starts. The repeat retained the hint and any built index. This sequence changes both the hint and the module history. It cannot isolate their individual effects.

| Reset query | Clocks | Positive credit | Credit above edge work | Allocated indexes | Indexed credit above edge work |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial | 1,000,003 | 24 | 8 | 5 | 5 |
| Large | 1,000,000,007 | 46 | 46 | 43 | 43 |
| Repeat | 1,000,003 | 46 | 33 | 43 | 30 |

The [input ledger](results/cases.json) contains images, pricing parameters, sampled behavior, reference states and distant requests. The Python ISA checked 12,288 full returns and all initialization paths in 1,549,528 individual clocks. Forty-five images visited 256 distinct core words in 256 sampled returns. The other three visited 16, 24 and 255. Two fixed-price images produced a single sampled cost, one rotation produced three and the remaining 45 images produced four.

The campaign supplied 144 distant requests for the 40 images with independent lap formulas. Its admission rule exercised 132 requests on 37 images, including 21 stops at the maximum unsigned 64-bit clock. All 112 matched-group requests ran. The twelve unexecuted requests belong to `fresh33`, `fresh44` and `fresh45`. None materialized an index. Eight additional images had no prespecified lap extrapolation. A distant state check uses independently counted whole laps and an instruction-level suffix. It covers the sampled endpoint, with no claim about unobserved intermediate events.

## Accounting checks

Each build checked 406,464 native direct endpoints, 406,596 exact direct endpoints and 224,832 three-call partitions per engine. The signed-integer reference stepped 1,369,083,217 individual instructions per configuration in the candidate tests. The comparator rejected all 92 single-bit corruptions. The independent one-step calibration matched on 1,048,576 trials.

In the instrumented build, each module invocation had to reconcile ordinary work, fixed and dynamic region execution and analytical debits against the requested budget. Native credit had to stay zero. The two 48-row ledgers are byte-identical with SHA-256 `10219ad1e252705fc8edd3745829db2e4d5fdef813010818a8ddeb73fd760671`. They exercise the same inputs twice. All counts above refer to one pass. The final source checksum verification passed.

## Replay

Read the [raw release](results/release.jsonl) and [instrumented](results/audit.jsonl) records alongside the [summary](results/summary.json). Reproduce from the Hyper-ID4 directory using a fresh output path.

```sh
set -eu
b=experiments/v3.8/blind
out=$(mktemp -d)/trial
python3 -B "$b/campaign.py" "$(cat experiments/v3.8/SEED)" "$out"
for f in draw.json cases.json release.jsonl audit.jsonl summary.json
do
    cmp "$b/results/$f" "$out/$f"
done
```
