# Prism paired timing protocol

This development panel measures the latency of exact state queries on eight fixed, purpose-built ROMs accepted by both engines. The fresh blind campaign in `../lab` measures generalization separately. Every timed arm must answer the entire panel. A refusal, an unexpected fallback or a wrong answer aborts the run. Report failures and reasons alongside any incomplete experiment.

## Reproduce

From this directory, run `make dev` for the instrument check with synthetic timestamps. After the freeze, run `make race CPU=3` with an allowed CPU on the measurement host. This writes `ledger.json` and `summary.json` under `../../../build/prism/bench`. Publishing both files in this directory enables `make check`, which rebuilds the reference, reruns every engine, reconstructs the score and compares it byte for byte. The commands use Linux, taskset, Node 20 or newer and Python 3.10 or newer.

## Experimental units

Each ROM runs five episodes of 24 calls. Each episode starts a fresh plan with a declared use count of 24. The previous reply supplies the next starting state for the four whole-return tracks. The clock track edits the previous **input** at the return boundary to let every invocation ask an independent arbitrary-clock question, including queries ending inside the loop. Python generates the full reference stream. JavaScript generates the edits again from each engine's own state and checks every resulting input.

| Track | Request | Edits before each call |
|---|---|---|
| window | 512 returns | Rotate edits across four live digits |
| erase | 2^80 + 37 returns | Change R0, flags and an overwritten digit |
| translate | 2^80 + 37 returns | Toggle the high bit of alternating additive digits |
| rotate | 2^80 + 37 returns | Same four-digit pattern as window |
| clock | 2^80 + 37 + 7i clocks, i from 0 through 23 | Same four-digit pattern applied at the entry PC |

Six arms run on the same inputs. The primary comparison uses Relay forced through its steward backend and Prism forced through its own backend. The other timed arms are Relay automatic and three single-switch Prism ablations disabling erasure, symmetry and splitting in turn. An untimed Prism automatic control runs twice per episode at replay and must produce identical answers and instrumentation. The two automatic policies can select scalar execution on the medium horizon. BigInt requests ask for compiled execution.

## Independent predictions

Every ROM executes five stages on every return. Two additive digits A and B advance by odd constants modulo 16. Their store watches test the low two bits and trigger a zero add with a counted delivery. Two other digits P and Q live in the top three and top five nibble values. They advance by one with a set wire on overflow. Each overflow skips one clock. A fifth load is followed by a constant assignment and store. In even-numbered programs the flags can retain information from that load for one extra return. In odd-numbered programs a final add refreshes them immediately. The last store always contributes one delivery. The first four programs have independent dynamics. In the other four a P overflow also toggles the high bit of the already updated A.

For n returns, let u and v be the integer quotients of (P − 13 + n) by 3 and (Q − 11 + n) by 5. The cost is 35n − u − v. The two digits end at the corresponding remainders plus 13 and 11. A advances by n times its step plus 8u on feedback programs, all modulo 16. B advances by n times its step. Each low-bit delivery condition selects one residue class modulo four because the step is odd. The high-bit change preserves those conditions.

B forces a multiple of 16 returns, P a multiple of 3 and Q a multiple of 5. Their least common multiple is 240. Over 240 returns the 80 feedback toggles cancel, A and B close and the cost equals 8,272 clocks. After at most two returns the auxiliary state is determined by the live digits and their recent past. This gives an independent period prediction for the full-state scalar trace. In the translated representation the additive periods become eight. Feedback joins A and P into a component of period 24, since the low three bits advance independently of high-bit toggles. With symmetry disabled, the three-round A update is an odd increment modulo 16, giving period 48 for that pair. With splitting disabled, the joint quotient has period 120. The lab checks these component periods on each applicable compiled answer.

For each input the Python scalar reference executes individual instructions and compares full states at the entry PC through the first repeat. It checks the first 47 clocks against the earlier Dispatch reference. The panel checks the scalar period, lap duration and all delivery gains against the preceding identities. On whole returns the formulas also check the complete final state, elapsed clocks and delivery counts. On clock queries they bracket the stop between consecutive complete returns and bound every delivery count. The scalar tail supplies the exact interior state. Every timed answer must match the full Python result, including PC, registers, flags, RAM, elapsed clocks, complete returns, residual offset, counts and public hits. The timing boards are quiet. Public stops are exercised in the separate validation campaign.

## Timing and scoring

One process with a single allowed CPU and OMP_NUM_THREADS set to one loads both engines. Monotonic nanoseconds cover plan creation, caller edits, dispatch and state queries. First use includes lazy specialization. Cloning the initial fixtures, preparing budgets, hashing, validation, oracle construction and module loading fall outside the timer. The process keeps all pauses during measured intervals. Cumulative samples end after setup, after the first reply and after the last reply. Reuse is the last timestamp minus the first-reply timestamp. Cold means a fresh plan in the warmed process.

The schedule has one discarded warm-up block followed by six scored blocks. Each block sorts episode IDs by a digest of ID and block number. Within each episode, add a rotating offset to the sequence 0, 1, 5, 2, 4, 3 modulo six. Every method occupies each position once and every distinct ordered neighbor pair occurs once across measured blocks. Python checks both properties and reconstructs the full schedule. The ledger holds 1,680 rows, including warm-up. Each holds the episode index, method index, block and three cumulative times. This covers 40,320 responses, with 34,560 scored.

For each method and time window, take the six-block median per episode and sum over the panel. The primary ratio divides the forced Relay total by the forced Prism total. Ratios above one favor Prism. For each episode also take the median of six same-block method-to-Prism ratios. Report the range, median, median absolute deviation and count above one across episodes. The group summaries reuse overlapping subsets. The timing observations share a process, programs and a host. Interpret the ratios as descriptive measurements on this panel. Timing variation never determines whether the correctness checks pass.

The work tables count one replay per episode. They sum steps, partial replies, builds, component reuses, suffix returns and clock probes. Profile, component, erased-bit and rank fields are sums of episode maxima. Relay builds graph intervals and Prism builds local orbit rows. These units have different construction costs and memory layouts. Engine-specific counters left at zero for another engine carry no comparative meaning.

The ledger commits to the panel, ordered raw samples and deterministic result digests. Every repetition must reproduce its result digest. The JavaScript checker injects errors into actual clock answers and ledger records. A separate Python scorer recomputes the ledger digest, ordering, group totals, paired statistics and work aggregates, then tries altered scores and a rehashed schedule permutation. The development target supplies deterministic artificial timestamps to test aggregation. Replay verifies consistency with the published evidence. Timing authenticity still depends on the measurement host and collection process.
