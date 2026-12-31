# Ahead-of-time C17 projection

[API](bridge.h) · [Adapter](bridge.c) · [Image exporter](export.js) · [Test and benchmark](test.c) · [Raw samples](samples.csv) · [Summary](summary.json) · [Deployment](deployment.json)

The projection compiler emits a C function that advances a certified prefix of whole, quiet intervals. The native adapter completes each request with the previous C Dispatch engine, including the first observable clock or a partial interval. This deployment has a fixed specialization per generated image. The portable compiler can build additional variants during execution.

## Build a deployment image

In Node, call image from [export.js](export.js) with a simple C identifier, the [portable device and wire descriptors](../../dispatch/Portable.md), representative states and an optional Boolean forcing a single network. Use ordinary ASCII letters and digits for names beginning with a letter. Use distinct names and avoid reserved C identifiers. Descriptors must be valid for both engines. Each native watch has a single mask per RAM digit. The exporter rejects duplicate RAM digit predicates in one watch. Source and ROM images use the supplied application data. The analysis has no application-specific recognizers.

The resulting C text includes the generated functions and a constant ProjectionImage. Include the text in one translation unit. See [images.js](images.js) and the include search paths in the [Makefile](Makefile). Compile the adapter with the earlier C runtime. Keep the emitted functions, ROMs, observation lists and wires together. The prefix specializes the complete configuration. Treat the image as immutable trusted build output.

Create a ProjectedPlan using projected_new with the address of the generated image. This allocates scratch space and builds the native fallback. Pass the plan to projected_run along with an Id4Port array in input order, the device count, the budget, a positive fallback speculation window and a ProjectionLog. The caller supplies valid architectural flags. Use one active caller per plan. On success the ports carry the final states and all simultaneous public masks. On failure caller ports and log stay unchanged. Call projected_free when done.

ProjectionLog records whether the guard accepted, the block duration, compiled and folded device-clocks, the unprojected receipt, total elapsed shared clocks and total routes. The native contract uses the aggregate wire count. The generated prefix interface separately fills a per-wire count array. Guard refusal routes the entire request to Dispatch. This includes a changed read-only value, an incompatible PC phase or an excessive prefix budget. Existing fallback limits and saturation flags apply. The prefix has a cap of two to the forty-eighth clocks. Tail and block fields use different units as specified in [projection.h](projection.h) and the [Dispatch API](../../dispatch/native/README.md).

## Correctness

The four default railway images cover private independent groups, the same private program merged, junction reporting and every-station reporting. Sixty-four initial samples vary the queue, cooldown, PC phase, flags and initial register contents. The [release and sanitizer transcript](checks.txt) covers 7,936 comparisons against native lockstep, all 27 offsets, zero budget, the exact departure boundary, 3,602 public stops and 1,469 simultaneous stops. It includes 2,072 calls with folded work and 7,421 with a residual call. The 1,280 deliberate guard failures change a register, PC phase, dwell or open bit. Refusals must leave input states intact and the bridge must still produce the correct full answer. Address and undefined behavior sanitizers ran with leak detection disabled.

The [independent Python campaign](../lab/README.md) executed generated C on an additional 44 networks through 504 requests, including counts above the 32-bit limit and multiple history depths. It checks a separately implemented scalar tail and individual wire counts. Both backends use the same compiler analysis.

## Measurements

The supplemental native driver used the same default topology throughout and the first sixteen of the 64 varied initial states in each batch. Each query advances 100,000 beats, or 2,700,000 shared clocks. One batch transfers 3,266,720 trains. Every method returned all processor fields, hit masks, aggregate transfer count and elapsed time. The gate checks results outside the timer. The direct and specialized controls implement the domain recurrence with the known fixed routes and dwell constants. The specialized control also folds repeated whole-layout queues and cooldowns. These constants live in the benchmark driver.

One warmup preceded ten measured rotations. Linux monotonic wall time was measured on logical CPU 3, AMD EPYC 9V74, GCC 14.2, optimization level three. Each rotation constructs a fresh plan where applicable. The measured execution spans include call overhead, output materialization and runtime checks. The table uses medians of ten batches. Execution per request is batch duration divided by sixteen. Ranges refer to those means. The total includes setup, with teardown outside the timer. The shared host showed substantial timing variation.

| Method | Runtime setup µs | Execution per request µs | Range µs | Setup plus 16 queries µs |
| --- | ---: | ---: | ---: | ---: |
| Direct station arithmetic | 0.030 | 707.887 | 580.458 to 1,022.670 | 11,326.208 |
| Specialized repetition | 0.020 | 0.889 | 0.824 to 1.168 | 14.297 |
| Prior Dispatch automatic | 22.380 | 451,510.185 | 417,907.524 to 489,744.645 | 7,224,186.820 |
| Generated components | 129.677 | 1.219 | 1.000 to 6.010 | 186.627 |
| Generated whole network | 24.022 | 2.163 | 1.485 to 5.833 | 68.739 |

The generated component kernel took 1.37 times the specialized solver's median execution time. Its median runtime setup was unusually expensive. The merged variant won on the setup-inclusive batch metric. Even with a common constructor the environment and preceding workload can affect this measurement.

### Deployment charge

The separate [deployment script](deploy.py) measured three builds on the same CPU. Each generates all four images, compiles the images and test driver, then compiles the older runtime, bridge and links the executable. Median total wall time was 4.330 seconds, with totals between 4.303 and 5.059 seconds. The generated include is 202,789 bytes. The executable is 135,464 bytes. These costs apply to the whole demonstration build. They are excluded from the already deployed query table. No model-specific incremental compile estimate follows from these samples.

### Investigation of the prior scheduler

During development both an unrestricted window and a bounded one passed the 64-input checks. The unrestricted case spent substantial time on speculation. We selected an 8,192-clock fallback window and sixteen inputs before collecting the recorded rotations. We retained the unusually slow comparison. The [diagnostic run](inspection.csv) with the same inputs quantifies why extrapolating that row is risky.

A lockstep pass performed exactly 345,600,000 device steps. The previous automatic plan used sparse execution for the entire batch. With the measured window it made 1,647,625 leaf queries and 374,373 replays. It folded 278,414,496 device-clocks and charged 1,422,326,926 scalar, native or certified leaf clocks, including discarded work. A quiet processor can run far ahead of a peer's early transfer before the earlier engine finds the shared deadline. The 512 and 2,048 window controls also had heavy replay costs. These are separate single diagnostic passes. A comparison with the compact domain solver is more informative about the overhead of generated recurrence evaluation.

Use make test, make audit and make verify to check the deterministic evidence. Use make inspect CPU=3 for a fresh diagnostic that compares every non-timing column. Use make race CPU=3 and make deployment CPU=3 for fresh timing records in the product build tree. Substitute an allowed CPU number as needed.
