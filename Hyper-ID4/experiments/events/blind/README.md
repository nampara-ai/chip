# First-event holdout results

The first [seed](SEED) drawn after the [freeze](../FROZEN.sha256) produced 48 distinct 256-byte images from 16 recipes in three placements each. Every designated wrap trajectory crossed the address boundary. The [protocol](Protocol.md) defines the sampling and reference model. The [draw record](results/draw.json) binds the seed to the manifest. No image was replaced.

The independent Python interpreter supplied 472,041 instruction steps. Shared trajectories generated 2,574 queries. All matched the first clock, complete architectural state and simultaneous hit mask in both builds. There were 782 queries with a hit, including 270 ties. The [optimized](results/release.jsonl) and [undefined behavior sanitizer](results/audit.jsonl) reports are byte-identical. The comparator rejected 574,002 damaged records. In the exact witness tests, sampling the state one instruction early changed the first time or hit mask on 42 images. Using the next opcode changed it on all 48.

## Where the engine certified work

The engine compiled at least one level for 94 of the 144 watch sets. Across repeated queries and overlapping intervals, 769 calls used a certified block. Together they credited 1,058,581 of 1,497,851 elapsed clocks. Among the 782 hits, 190 used credit, accounting for 126,927 of 138,835 elapsed clocks in that subset. Credited clocks measure coverage. Host speed and preparation time require separate measurements.

The [summary](results/summary.json) groups the original longest-budget call for each watch set by family and placement.

* Exact tied watches used certification on 42 of 48 images. They covered 44,482 of 45,510 clocks, with 39,402 credits from the six four-stage cascades alone. The six arbitrary-byte images reached their first ties through ordinary stepping.
* The mixed masked watches used ordinary stepping on all 48 primary queries. The broad opcode condition matched within one to 94 clocks. It won alone on 42 images and tied on six. This draw gives little evidence for accelerating distant partial-mask hits.
* Silent primary queries credited 252,939 of 336,489 clocks on 44 of 48 images. The six trap programs used credit on 300 of their 41,451 clocks. Positive credit can describe a small part of a run.

Each [input record](results/cases.jsonl) stores a ROM, masks, budgets and independently generated answers. Join the reports by image index, watch label and query order. The three placements share the recipe. Aggregate counts weight long queries and repeated intervals heavily. These counts describe the drawn programs and the specified observation contract.
