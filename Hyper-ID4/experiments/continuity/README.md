# Hyper-ID4 Continuity

**Current release** · [Precision correction, second draw and latest measurements](precision/README.md) · [Current freeze](https://github.com/nampara-ai/chip/commit/cb51a930b55eaacd5f7634b1fdfa8716b3bb8a77)

[SDK](API.md) · [Proof](Proof.md) · [Algebra](Algebra.md) · [Compiler](web/continuity.js) · [Resumption](lab/README.md) · [Timing](bench/README.md) · [Volatile C experiment](separate/README.md)

Continuity builds on [frozen Prism](https://github.com/nampara-ai/chip/commit/8470d6d7d0816fdc8f287cc7775a65c324103f86). It calculates digital ID4 state at a requested clock, return or public event. The first [compiler freeze](https://github.com/nampara-ai/chip/commit/81df0e2eb5876e83e4e8409bfc7f35ba98ba22f9) has tree 89f6fa0d98fa7f1f71633bab6cc6f807ac9f7396. The freeze contains the engine, protocols, generators and verification instruments. The seed, results, overview, SDK and supplemental arrival check follow it. The second freeze adds a safe integer guard for long returns and a second campaign. All changes live here. Existing products and their evidence stay intact.

## Fixes and limits

* Mid-loop resumes can start from a serialized state with edited registers, flags and RAM. A short exact prefix can reach a usable specialization. The engine accounts for every wire and public event along the prefix. Ordinary and BigInt automatic calls share the same routing within the ordinary range.
* Completion checks prevent a truncated prefix from standing in for a requested return. One fixture requires 300 ticks to return and previously stopped at 256. A repeated state that excludes the requested return can trigger explicit refusal. Zero clocks and unconditional publication avoid needless profile construction.
* The symbolic solver discovers simultaneous XOR translations across multiple digits. It checks closure and all local rewards and stop predicates. Fourteen linked examples spanning three through sixteen digits each need eight rows. The orbit cache tracks all live owners of shared keys. The [algebra proof](Algebra.md) states the completeness bounds.
* Quiet loops can reuse guarded instruction segments. A rule checks the starting PC, registers, flags and RAM digits read before overwrite. It applies the observed writes and preserves all other digits. The [eight-level C nest](separate/README.md) first reaches its terminal instruction after 14,998,831,097 clocks. The fresh exact query executes 2,694 ticks individually. The direct JIT run executes every clock.
* The native route extends the v3.8 evaluator to wide clocks on qualifying quiet boards. It searches for a period and requires a complete state recurrence. Its search can miss a period. Resource or proof limits can produce an explicit Refusal. General arbitrary-program fast forwarding remains open.

## Evidence from both freezes

[Resumption tests](lab/README.md) passed 13,628 continuations including the 768 BigInt refusals of the frozen control. The [separate campaign](segments/results.json) passed 1,196 direct comparisons. A second draw added 6,916 continuations and 1,196 direct comparisons. Each draw covers 32 resumption and 60 quiet-loop ROM instances from known families.

The [catalog](tests/catalog.json) checks all sixteen historical programs from reset and from an interior pause at each of 1,000,000,000, 2^80 + 1 and 2^127 + 12,345 clocks. All 48 endpoints matched the [independent references](oracle/README.md) and all 48 split runs agreed. At the widest target two used a bridge into Prism, five a bridge into Steward, four a repeated full state and five the native worker. Each program also passed Number and BigInt checks at 65,537 and 100,003 ticks against direct execution. This describes the combined automatic engine. The symbolic specialization alone has narrower coverage.

The first [paired timing study](bench/README.md) measures automatic selection. Its primary 40-episode ratio was 1.037 in favor of Continuity. Across 56 episodes the paired median was 0.995 and warm reuse cost increased about 10.5%. The [second study](precision/README.md) gave a primary ratio of 1.051 and a 10.45% warm reuse cost increase across 56 episodes. No timing threshold decides correctness. The engine remains experimental.

## Checkout validation

Use Linux, Node 24, Python 3.10 or later, GCC with ASan and UBSan, GNU Make, coreutils and taskset. Run from this directory. Intermediate products go under the chip's build/continuity directory. No third-party Node modules are needed.

| Command | Coverage |
| --- | --- |
| make native | Build the optional native fallback |
| make verify | Verify frozen sources, prior manifests and evidence |
| make tests | Test contracts, scalar boundaries, algebra, scaling, profile ownership and native worker fixtures including sanitizer builds |
| make -j4 replay | Regenerate references, catalog, both draws, segment studies, timing scores and C checks including recorded wall-time arithmetic |
| node separate/arrival.js | After replay, independently search for the first stationary jump in the regenerated C image |
| make race CPU=3 | Run a separate timing study on an available logical CPU |

The frozen [manifest](FROZEN.sha256) covers source and test dependencies. The [evidence manifest](EVIDENCE.sha256) also covers the subsequent draw and supplemental files. Replay runs semantic checks and rescoring. It uses the original recorded timing samples. Full native wall measurements use the separate [lowering protocol](separate/Lowering.md). The mathematical arguments describe the algorithms. The finite verification campaigns are implementation evidence.
