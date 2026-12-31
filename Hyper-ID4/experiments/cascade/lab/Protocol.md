# Cascade transfer study

Freeze the engine and its dependencies, this protocol, the Makefile, [program generator](generate.py), [reference](reference.py), [scorer](study.py) and [engine driver](run.js) before sampling. Record the local freeze commit. Check its manifest, draw 32 operating system random bytes once and retain the lowercase hexadecimal seed in SEED. Development uses the all-zero seed. Keep the first outcome including any refusals. The authors control custody of the seed and code. This experiment measures generalization to fresh instances of declared families. The additional control layouts and test generator stay outside the compiler.

## Inputs

Derive one Python random stream per family and index from a digest of the seed, family and index. Derive budget streams separately. Build one 256-byte program per board with a random background, rotated entry address, shuffled logical-to-physical digit order and variable exit ladder. A conditional branch can jump directly to the next stage or take the inverted path through an extra jump. The last stage always returns. Each query loads an independent starting state. Reuse each plan with changed RAM and register parameters, then revisit its first input. Modify the source descriptors after construction to challenge snapshot ownership.

Use eight programs per family. Two register and memory profiles per program give 96 positive configurations.

* Dense uses sixteen digits. Each stage XORs an even mask then adds or subtracts an odd operand. Carry or its complement controls propagation. Require a complete sixteen-cycle local permutation and an odd event count at each nonterminal stage. In the first profile require at least three events per local period at every such stage.
* Irregular follows arithmetic with a conditional extra logic operation or shift. The skip can alter state, cost and future events.
* Transient masks an arithmetic result with an even number. The odd starting digit must leave the initial state permanently. Three heads mask to zero with an inverted zero gate, making later digits unreachable.
* Echo conditionally stores the same digit twice, so per-stage visit counts alone cannot recover transfers.
* Optional conditionally suppresses the store. The last computed value can differ from the final RAM digit.
* Public uses sixteen local permutations initialized at zero with one continuation on every sixteenth activation. The tenth digit receives its first event on root round 16^9. Its store simultaneously raises publication bits nine and 63. Include requests on both sides of this exact stopping point.

Watch all stores per digit, stores with carry, a sampled register value and one absolute post-store PC. A union wire counts once per store including overlapping watch matches. Every wire in the positive cohort contributes zero to RAM, so firing times and transfer counts can be scored independently.

Fifteen control boards use cross-digit writes, stage aliasing, mismatched load and store destinations, an invariant register change or a foreign digit in an active predicate. Some layouts may remain eligible. Require correct results at all short deadlines including at least one fallback. Report accepted and other counts separately.

## Oracle

The Python reference uses the [earlier CPU's signed arithmetic reference](../../../reference/ID4-3G/verify/id4.py) and [scalar delivery implementation](../../dispatch/lab/campaign.py). For a single local activation, derive its output digit, continuation, clock charge, four observation counts, last R0 and flags from the generated semantics. Include the conditional skipped instruction and the terminating stage's entire ladder charge. Check every row on all sixteen initial digit values with two complementary scratch patterns by executing the machine instructions to the precise successor PC. This validates each row even at unvisited depths.

For each activation count up to 2^48, use binary lifting. A row for twice the length uses its first half's output as the next lookup index. Add clock, transfer and continuation totals from both halves and keep the second half's terminal register and flags. Compose the powers selected by the activation count. Drive the next independent digit with the preceding digit's continuation total. A digit's activation count can be zero. It then retains the input value. Comparing the visit vectors after N and N − 1 rounds identifies the last digit reached and supplies the terminal register and flags. For a public profile, a positive tenth-stage activation count excludes that prefix.

Find the longest affordable quiet prefix by testing each binary place from high to low. Finish with the scalar machine for the residual instructions or up to the first public hit. All arithmetic uses Python integers. Cross-check the entire reply by scalar execution at short elapsed times. Pass the engine boards and requests through standard input. The Node process receives no oracle answers.

## Checks

Each positive configuration begins with 4,096 requested rounds. Require cascade execution and positive folded work to permit budgets above 4,096. Record every suppressed request. Compare round zero and one, 2^40 − 1 and 2^40, clock zero and one, the first return and adjacent clocks, clock 512, the three clocks around 2^32, three around an independently sampled large round boundary, 2^48 − 1 and 2^48. Public boards have six additional event-adjacent budgets. Recheck every round result by clock deadline. For quiet 2^48-clock calls, split at a different large complete-return boundary and compare recomposed answers.

Score the complete architectural state, elapsed clocks, public masks and per-wire totals. For positive cascade answers check round count, partial length and the sum of folded and residual clocks. For each accepted preflight answer independently corrupt elapsed time, a transfer count, the overflow flag, public bit 63, round count, partial length and residual work. Require all seven changes to be detected. Keep per-family totals, oracle input and output digests, per-stage local profiles, elapsed times and visit vectors for unrestricted 2^40-round prefixes. The unrestricted prefixes in public records refer to the formal recurrence with observation suppressed. Actual public answers stop at the first event.

Use Python 3.12 and Node 24. Run `make check` for byte-for-byte replay of the recorded sample. Timing variation has no bearing on acceptance.
