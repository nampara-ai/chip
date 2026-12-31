# Direct clock campaign

Before drawing a fresh seed, include `web/rank.js`, the integrated engine, and the files in this directory in the Context freeze. Development uses an all-zero 256-bit seed. For evaluation, generate a single new 32-byte seed with the operating system random source and save it as 64 lowercase hex digits in `SEED`. Retain this seed and every failure. Run `python3 -B campaign_rank.py "$(cat SEED)" > results.json`. Replay with `make check`. The manifest covers the code and protocol. The seed and results arrive later.

## Sample

Use four distinct images per family, two initial profiles per image. Require 28 unique byte sequences. The first four families reuse Feedback's span generator. Bridge includes a last-to-first payload. Store uses explicit writes to earlier digits. Mesh includes simultaneous wires and ordered reductions. Public replicates a watch at high bits and publishes tied events.

Three additional families start from fresh mesh images and insert five to eight feedback gates on different lower digits. An extra conditional SET redirects one nonzero successor to the stage's continuing input. The redirected value differs from the marker. Reaching that value on the original cycle leads directly to the marker. Each changed stage still reaches its marker from every input. The two profiles share invariant register values. Funnel uses these changes directly. Basins replaces the final arithmetic pair with identity operations and uses two distinct terminal seeds. Selective publishes tied watches, including bit 63, on a zero or sampled nonzero store. Reachability comes from the execution semantics.

The first 19 budgets per profile include short instruction and return queries, the ordinary domain limits, a 64-bit power of two, large decimal values, and adjacent clocks above 2^1024. The harness adds boundary neighbors around the decoder's marker and a distant lap multiple. For public events, it also requests neighbors of the first publishing return and clock using Feedback's endpoint. These added points depend on the systems under test. The compiler receives devices, wires, state and query arguments. The harness retains all generator metadata.

## Checks

Require forced direct dispatch for every query. Compare the integrated and standalone direct evaluators to frozen Feedback for state, hits, elapsed clocks, all wire counts, complete returns and partial clocks. Compare orbit metadata from the two grammar implementations. Both share processor semantics and related inference code. On the four original families, additionally check the independent Python distance model and its cumulative-cost bisection. For each of those profiles perturb 24 answer fields individually on a fixed request and require the comparator to detect every change.

Check reported elapsed intervals up to 511 with the Python instruction interpreter on all families. For each wide clock answer without a hit, compare extension by 127 clocks with dense execution from that endpoint. Extension tests local consistency. The wide cases of the new families rely on Feedback for absolute endpoints. Check work bounds per request. Store digests of inputs, raw replies, images and independent answers. Preserve per-family trial counts and maxima. Timing has no role in acceptance.

The deterministic controls separately exercise aliased program counters, preserved flag bits, alternate publication locations, giant horizons and structural refusals including a stalled nonterminal. Use `make dev` to repeat the development sample.
