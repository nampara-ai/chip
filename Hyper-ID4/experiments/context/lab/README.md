# Unsynchronized handoffs on held-out ROMs

The first draw after freeze `e1df8ad09d9b9e6efd868bba04a2b8f38bf6a2ed` passed the [protocol](Protocol.md). The [seed](SEED) reproduces forty distinct ROMs and two start states for each. Run `make check` here to verify the freeze and reproduce [results.json](results.json) byte for byte.

The conditional wire changed the timing of a future branch on every positive profile. For instance, take Mesh image 1, profile 1, using the zero-based indices in the record. In the intervention, the last stage observed a one in the first digit. The active wire left that digit at two. Zeroing its bias left it at fifteen. The wire fired once in both cases and all other state fields agreed at the return. The second stage next ran in round one with feedback active and round thirteen with its bias muted. Changing the incoming bit to zero made both replies identical.

| Family | Profiles | Scored replies | Wide calls | Additional causal comparisons | Detected field changes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single | 16 | 480 | 288 | 96 | 656 |
| Double | 16 | 480 | 288 | 96 | 656 |
| Mesh | 16 | 480 | 288 | 96 | 736 |
| Public | 16 | 480 | 288 | 96 | 736 |
| Control | 16 | 96 | 0 | 0 | 0 |
| Total | 80 | 2,016 | 1,152 | 384 | 2,784 |

Frozen Feedback declined certificates for all eighty starts. Context compiled all sixty-four in-scope starts, producing 198,976 local rows across those certificates. All sixteen out-of-scope starts hit the handoff limit, refused forced and wide execution, and gave exact ordinary fallback replies. The formal uninterrupted trajectories reached between three and fifteen distinct leading-digit pairs at terminal visits. The scalar CPU traversed 13,760 complete forced terminal returns across all inherited vectors and terminal inputs. Another 672 short replies were checked from their original states.

Across the forty-eight quiet starts the minimum eventual period ranged from 1,191,164,571,442,601,230 to 6,148,914,691,236,517,184 rounds. The longest transient lasted 2,250,740,320,094,754,314 rounds. The independent oracle used between seventeen and eighty-six intervals to find repetition on the full set of positive profiles. Its integer residual extrema agreed with the compiler throughout. Ninety-six queries advanced at least 10¹⁰⁰ guest clocks. These are exact state queries. The longest budget says nothing about scalar clock throughput.

On the public profiles the first deliveries occurred between 26,459,916,841,672,051 and 734,976,295,271,927,749 clocks. All 256 replies that stopped for publication included both enabled bits and the delivery effects. Sixteen stopped exactly at their requested deadline. The causal probes mute publication to inspect the subsequent return.

This sample tests a known population of nonlinear nibble chains. Its long-horizon checks depend on the independent interval calculation and the shared processor specification. The field changes test the scorer's sensitivity to individual errors. The [native checks](../native/README.md) separately test local rows and windows.
