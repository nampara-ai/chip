# Same engine, two selectors

The [separately frozen comparison](../adaptive/race/README.md) gave the candidate 6.03% higher total latency. The original module also served the forced controls. An imbalance in runtime warmup was plausible. This [supplemental control](Protocol.md) uses one engine instance for all methods. It repeats the same 72 images and four fixed controls. No new ROMs enter this sample.

The effect changed direction in all three processes. Values are sums of medians in milliseconds over the 72 short traces. The table gives paired wins on those traces and the candidate/original ratios, first for the 62 identical routes then the 10 changed routes.

| Process | Candidate | Original | Dense | Compile | Paired wins | Total ratio | Same | Changed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 112.163 | 124.741 | 124.625 | 596.483 | 36 | 0.899 | 0.984 | 0.626 |
| 2 | 108.417 | 122.162 | 115.726 | 600.914 | 46 | 0.887 | 0.983 | 0.610 |
| 3 | 120.898 | 137.320 | 121.592 | 621.695 | 39 | 0.880 | 1.006 | 0.539 |

The largest contributions vary. Omitting the single biggest saving separately in each process leaves 6.25, 1.20 and 8.06 ms of aggregate savings. This sensitivity highlights concentrated benefits. Equalizing the execution module brought the unchanged routes close to parity and the candidate spent less on the changed decisions. This supports further work on selection and measurement. Runtime sharing, warmup, scheduling and host noise remain confounded. The original selector remains the default.

All [three sets of observations](records.json) reconstruct to the original stimuli, order and per-call decision and answer records. Each includes 12,312 checked calls with warmups. See [summary.json](summary.json). The [harness](shared.js) loads the frozen study functions, supplies a shared compiler and verifies the restored digests. Use `make control` in the parent directory. The repeated observations and primary comparison use different runtime conditions and should be kept separate.
