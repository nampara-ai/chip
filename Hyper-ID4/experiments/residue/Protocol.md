# Residue evaluation protocol

Freeze the compiler, SDK, tests, reference implementations, timing rules, pricing and generators together with Spectrum's three integrity manifests. Publish the freeze on hyper-id4-residue off Spectrum commit 60daef522a299eea041490059753c1e55758e7d1. Verify the remote tip and contents. Then draw the evaluation key once with the following command.

~~~sh
python3 -c 'import secrets;print(secrets.token_hex(16),file=open("evidence/SEED","x"))'
~~~

The generators and development examples are known before the freeze. The new key tests fresh parameters within these families. Use the first draw for every primary test. Keep every error, refusal, slow case and repeat. A compiler repair requires another published freeze and fresh evaluation. Disclose any instrument repair.

## Timing

Use three consecutive fresh processes pinned to one logical CPU, with one native worker thread. Follow the [registered timing and review rules](sdk/Timing.md). Run these measurements before the other panels. The primary score is the first process on the 48 paid comparisons from four shared families relative to Spectrum. Report the additional family, pooled scores, every repeat, all losses and the explicit and native comparisons. Each paid history includes setup and fallback. Report retained histories separately. Regenerate deterministic facts and run both reviewers. No timing threshold determines mathematical correctness.

## Exactness

1. [Memory](sdk/MemoryTests.md) has 32 graphs including three invertible controls. Require 29 memory admissions and no memory admission on an invertible control. Keep any other accepted method separate. Check both sides of sharp bounds, tied events, resets between rows, watches, edits, overflow, probe reuse and changed certificates. Include Spectrum decisions.
2. [Tail](sdk/TailTests.md) has 12 graphs. Require full admission, the explicit nonzero fourth-order and pair witnesses, the independent histogram calculation, the return checks, full giant endpoints and proof edits on all twelve. Include Spectrum decisions.
3. [Dense](sdk/DenseTests.md) has two historical panels of eight and eight new instances. Require all 24 two-bit projections, including the edited subset and independent wide comparisons. Record full-build decisions. Report partial answers separately.
4. Run the 48 Spectrum cases, 12 mixed graphs, 12 moving graphs and 18 prior transfer cases with the original keys and new compiler. The prior transfer script's main guard must be enabled when executed via standard input. Require nonempty complete ledgers, record refusals and verify accepted answers. Run the unchanged parent replay separately.
5. Run the fixed arithmetic, policy and sensitivity suites. Exhaust every two-row, two-coordinate binary pair with optional and mandatory reset patterns. Adversarial tests must detect 14 compiler edits, 17 policy edits and ten reference edits. For compiler edits require assertion failures in isolation and passing controls before and after. Freeze all ledgers and replay deterministic evidence from a clean staged tree before release.

## Separate transfer

After publication of the compiler, commission an independently designed workload generator and reference from the public interface. Publish the generator, oracle, scoring rules and hashes before drawing another 128-bit operating-system key into evidence/TRANSFER_SEED. Score every generated input. A refusal earns zero full-law credit. Report any error or missing coverage, including failures with sound fallback. Distinguish the two draws and the prior known controls. Finite trials cannot establish a population frequency for arbitrary programs.
