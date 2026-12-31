# Compiled native dispatch

[Interface](dispatch.h) · [Implementation](dispatch.c) · [Protocol](Protocol.md) · [Correctness driver](test.c) · [Timing driver](race.c) · [Raw timings](timing.csv) · [Summary](summary.json)

The C17 compiler accepts a padded ROM per processor, a set of ordered observations, the bits each processor publishes and the payload wiring. It builds a dense lockstep program and a sparse event plan from the same reduced graph. The adaptive policy can switch between them on a single request. The leaf event engine and the private-component scheduler come from the [fabric experiment](../../fabric/README.md).

## Using the compiler

Initialize each image with `id4_rom_init`. Call `dispatch_compile(roms, devices, count, wires, links, policy)` with positive count. It checks structural constraints before pruning, copies all inputs needed after return and owns the generated engines. The input Device engine field is ignored. Supply up to 64 watches per processor. Choose DISPATCH_DENSE for per-instruction execution, DISPATCH_SPARSE for the existing sparse scheduler, or DISPATCH_AUTO for adaptive selection. A null result indicates an invalid descriptor or an allocation failure.

Pass the original port order to `dispatch_run`, the port count, unsigned guest deadline, positive window and receipt. Each call uses the supplied states. A successful result includes the entire first public boundary or the deadline, whichever comes first. The returned RAM includes all committed transfers. Masks refer to the original observation order. On a zero deadline states stay unchanged and hits clear. Failure leaves the supplied ports and receipt untouched. A failed speculative calculation can affect internal cache occupancy. Use one caller at a time. Change any architectural state at a boundary. To replace the wiring or firmware, compile a new plan and reuse its predecessor's ports in the desired order. Dispose of a plan with `dispatch_free`.

Use `dispatch_stats` for input sizes, retained watches and wires, the number of PC-dependent watch candidates, private group count, cumulative mode statistics and the predictor. Each retained watch at each possible instruction address contributes one candidate. Dense ticks and sparse ticks count committed shared clocks. Switches count mode changes, including movement from a probe to a sparse tail in one call. Statistics saturate on overflow. The receipt's scalar counter includes dense ISA steps. Its queries count leaf calls through the sparse scheduler. Native, scalar, certified, folded and replay counters otherwise follow the [fabric contract](../../fabric/Proof.md).

All three policies share the same allocation strategy. Each processor has its own leaf engine, 256 candidate gate pairs, an opcode table and up to 64 compact observations. This supplies a matched comparison of execution paths and charges the dense comparator for an available sparse plan. A separately optimized dense-only runtime could reduce its preparation cost. Symbolic graphs are allocated lazily by the sparse leaf engines. Graph construction and the cost of very long ordinary execution can exceed any predicted work budget.

## Why lowering preserves behavior

For each watch, include its bit in the initial relevance set exactly when it may be published or used by a wire. An unused bit can affect scheduling granularity but has no route or observer. All 256 instruction addresses are legal starting points. The compiler examines each one, including addresses beyond the supplied image length which the architectural loader fills with zero.

At a given PC the fetched opcode is fixed. Test the opcode mask, then the possible eight-bit successor addresses. A conditional branch uses the flag it leaves unchanged. If the watch constrains that flag, eliminate its incompatible edge. Relative offsets sign-extend the low nibble and wrap modulo 256. For register immediates check the constrained output bits directly. A register move equates its source and destination after the move. A load or store equates the selected RAM digit and register zero. A flagged result has a zero flag exactly when its output is zero and a sign flag equal to bit three of that output. The compiler rejects contradictions among the watch's selected bits using these identities. It conservatively retains other cases.

The resulting gate at each PC contains two 64-bit masks. The unconditional mask contains observations with no RAM, register or flag constraint that match every legal successor. The conditional mask checks the full post-state at execution. Both masks apply only to the fixed opcode at that PC. A watch absent from every gate cannot match any valid instruction. Removing its trigger from a wire preserves that wire's firing condition even on simultaneous matches. Removing a resulting empty wire can expose independent components. The compiler packs retained bits in order, applies the same permutation to triggers and public masks, and records the inverse map. Duplicate observations and bit 63 keep their original identities.

The dense loop snapshots the post-instruction RAM of every firing source. Other source fields stay unchanged throughout delivery because every wire targets RAM. The wires execute in stable SET, XOR, ADD order. Decisions use the original hits. Each triggered wire fires once, regardless of how many selected bits hit. When the earliest public mask is nonempty, every processor has reached that clock and all simultaneous effects are present. Induction gives the same result as the synchronous reference at every deadline.

For sparse execution the compact observations and triggers are passed to FABRIC_ADAPT. This uses the same semantics under [the group and routing proof](../../fabric/Proof.md). When the direct prefix ends without a public event the precise resulting state is the initial state for the remaining sparse request. No earlier public boundary can have been missed. Composing these two valid prefixes and expanding the resulting hit bits proves correctness for every selection, even after a bad forecast or a host edit.

## Cost model

All policy units are estimates of structural work. The selector never reads a host clock. Monotonic and thread CPU measurements occur in the laboratory.

The predicted gap starts at zero. Cap each new elapsed observation at 1,048,576 ticks. On a public hit take the integer part of one quarter of the previous gap plus three quarters of the observation. On a quiet return raise the estimate to at least the observed quiet length. This is a simple prediction across calls. Its accuracy can degrade under arbitrarily changed inputs or fragmented deadlines.

Both modeled prices start at 256. Let $L$ be elapsed shared clocks in a span times the processor count. The dense sample is $256+128R/L$, where $R$ counts routed messages. The sparse sample is $(192N+384S+3072Q+1024P)/L$, where $N$ counts native instructions, $S$ is scalar work, $Q$ counts leaf queries and $P$ counts replays. Each sample becomes one plus its integer part, clipped to 65,535. Average the previous price and the new sample with equal weights, rounding down. These engineering coefficients use work counters. They omit actual compiler, memory and callback time. They carry no claim of optimality.

The direct probe length is 48 plus the integer part of 96 times the ratio of sparse price to dense price, capped at 1,024. When either deadline or window fits the probe, use the dense loop. Otherwise an entirely private workload goes directly to the sparse scheduler. A predicted gap at least as long as the probe and a sparse price no greater than the dense price also selects sparse immediately. In other cases try a dense probe and promote any remaining quiet suffix to sparse. This policy can still promote a long expensive path. A small window can keep even a long deadline in dense execution. Window and deadline are explicit controls available to the host.

## What ran

The [manifest](FROZEN.sha256) at local commit b960619 preceded the [seed](SEED) and measurements. During development the first aggregate saturation check advanced the sparse counter to its maximum, then advanced the separate dense counter and expected overflow. The check correctly failed. The control now advances the same sparse counter a second time and verifies saturation. No compiler change was required for this test correction.

The [recorded checks](checks.txt) used 4,194,304 gate probes across every opcode, starting PC and flag combination, sampling the other input fields and masks. Of these probes 2,008,300 were rejected and 925,696 unconditional. The four targeted mutations changed a gate, a payload bias, a returned bit map and a ROM byte. All were detected. The seeded networks exercised 936,375 ordinary reference instructions, 196,810 route firings and 129 simultaneous multi-port outcomes. The three policies matched on every one of 4,608 comparisons, with 93 calls using committed folded work and 986 involving replay. This test uses independent synchronization and payload accumulation with shared scalar instruction semantics. Both release and sanitizer transcripts matched, including the maximum-clock query.

## Changing traffic on one plan

The [switching fixture](Protocol.md) runs sixteen processors with eight independent pairs, two potential publishers and seven consecutive traffic phases. It changes processor memory between phases while preserving wiring and compiler state. A conventional syntactic union of the private links would form one connected network. The compiler retained twenty of sixty-four observations and sixteen of thirty-two wires. Exactly twenty PC and observation candidates remain. In particular the store PC contradiction let the compiler remove the private bridges and recover eight independent components. There are 114,688 logical message deliveries and 28,672 shared clocks per complete trajectory.

The following table shows medians of seven measured rounds in microseconds of wall time. The timing machine was an AMD EPYC 9V74 with GCC 14.2, pinned to logical CPU three. The setup row measures fresh construction. Each total is the median of complete sums including setup, excluding teardown. Per-phase medians need not add to that value. The last column counts shared clocks spent in sparse execution by the adaptive policy.

| Phase | Adaptive | Dense | Sparse | Adaptive sparse clocks |
|---|---:|---:|---:|---:|
| Construction | 30.5 | 28.9 | 27.9 | |
| Quiet | 99.6 | 429.6 | 66.3 | 3,952 |
| First publisher | 533.0 | 505.5 | 1,858.2 | 3 |
| Quiet | 83.1 | 366.5 | 86.4 | 3,805 |
| Last publisher | 399.8 | 567.9 | 1,358.0 | 0 |
| Both on every store | 538.7 | 429.7 | 1,432.8 | 0 |
| Both with a value filter | 322.8 | 427.0 | 3,533.4 | 0 |
| Quiet | 82.8 | 312.6 | 64.1 | 3,922 |
| Total wall | 2,094.8 | 3,337.7 | 9,204.3 | 11,682 |
| Total thread CPU | 2,098.7 | 3,348.9 | 9,212.5 | 11,682 |

Adaptive selection changed mode five times. The direct path covered 16,990 shared clocks. Local folding covered 174,080 individual leaf clocks. The forced sparse policy folded 184,320 leaf clocks and incurred 1,799 replays, 1,792 of them in the alternating publisher phase. The adaptive path had zero replays. This is one favorable periodic topology using fixed masks and a known sequence of interventions.

The ratios of complete wall medians favored adaptive execution by 1.59 relative to dense and 4.39 relative to sparse. Adaptive execution won six of seven rounds against dense and all seven against sparse. Wall totals ranged from 1.93 to 5.49 milliseconds for adaptive, 2.59 to 17.82 for dense, and 7.32 to 27.77 for sparse. On several phases two policies performed identical work at different speeds. The single-host results establish the observed switching and exact ledger. The timing ranges warrant additional independent measurements before forecasting latency.

## Replay

Use Linux, GNU Make, GCC and Python 3.12. Run `make check` from this directory for the release, sanitizer and archive checks together. The individual targets are `make test`, `make audit` and `make verify`. The audit uses address and undefined behavior sanitizers with leak detection disabled. Both builds compare against [the zero-time ledger](audit.csv). The [ledger checker](analyze.py) verifies every timing sample's deterministic counters against the audit, rejects twenty field corruptions, and recomputes the archived summary. Time variation carries no pass threshold. Use `make race CPU=3` with an available CPU index for fresh measurements under the product build directory.
