# Paired selector study

This is a second study designed after the [first payoff measurement](../../bench/README.md). The observed overcompilation informed the challenger. Use one new 32-byte draw from the operating system after freezing the challenger, the driver and this protocol. Keep all outcomes, including losses and failures, and document any reruns. The fresh seed covers the same family definitions. A separate implementation runs the first study and its archived evidence remains intact.

## Sampling and cost

Import the frozen [input generator and independent references](../../bench/cases.js). Follow the [original protocol](../../bench/Protocol.md) for case construction, timing boundaries, integrity checks, case order, sign conventions, groups and controls. Use the same development seed of sixty-four lowercase a characters. The primary population has twenty new generated programs, each with five schedules. The 100 cases share programs and schedule prefixes. The two deep tracks and five railway schedules remain separate.

Use eight arms in every block. The first six keep their definitions. The two new arms use the same inputs, calling convention and budgets as their frozen counterparts.

| Arm | Engine | Reuse information |
| --- | --- | --- |
| dispatch | Original Dispatch auto | Unknown |
| projection | Original Projection auto | Unknown |
| projectionHint | Original Projection auto | Declared count |
| weighted | First weighted compiler, forced weighted | Unknown |
| auto | First weighted compiler, auto | Unknown |
| hint | First weighted compiler, auto | Declared count |
| next | Challenger auto | Unknown |
| nextHint | Challenger auto | Declared count |

Charge construction and all calls in each fresh plan. The eight measured rounds follow one complete warmup round. Rotate arm indices 0, 1, 7, 2, 6, 3, 5, 4 by case plus round. Each arm appears in each position once and every ordered pair of distinct neighboring arms occurs once per case across measured rounds. Pin the Node process to one Linux CPU. Run the two long first-process controls with the same eight balanced rounds and fresh child per arm. All 7,704 main trajectories and 128 child trajectories must match the reference. Each of 43,392 replies includes all state, elapsed clocks, hits and counts. The semantic replay uses all 4,736 arm and request combinations.

## Primary comparisons

Pair next with auto and nextHint with hint. For each pair report the challenger's win count, ties, median of baseline time divided by challenger time, ratio of summed medians, and signed saving in nanoseconds using whole-trajectory medians. Also compare each selector to Dispatch and the prior Projection with matching use information. Separate cold and warm estimates, timing dispersion, the family and schedule groups, deep examples and first-process controls. For each case count rounds where the challenger has strictly lower total than the paired first policy. Report a histogram for zero through eight such rounds and total ties. The rounds share a process and inputs.

For both policies, price each initial and final decision against the best complete measured median among Dispatch, matched Projection and forced weighted. Score exact optima, choices within ten percent, true and false weighted commitments and declines. Pair each first decision by round. Record exact optimum counts for both correct, first correct alone, challenger correct alone and neither correct. Count strategy changes and decision variation on repeats. The predeclared regret measures include the median actual ratio to hindsight, ratio of sums, positive excess, losses over ten percent, and the static gap costs of missed and excess weighted choices. Summed initial-decision costs across trials divide by eight. Actual timing includes online changes of strategy. All speed and choice metrics are descriptive. Correctness checks use exact equality.

Also sum the five schedule medians within each program. Count paired wins over the twenty program sums and report the spread of paired multiples. Recompute the ratio of all remaining summed medians when each program is omitted once. Record the range and median of these twenty ratios as a sensitivity check. The five declared families and shared timing process limit population inference.

## Evidence

The [driver](race.js) adapts the previous measurement code to eight arms. It checks order balance and known synthetic costs including distinct matched optima, paired decision accuracy, reversed speed results and switches. Verification regenerates the case and reference signatures, checks every raw row and its time and work accounting, exercises mutated rows and regenerates the summary with file digests. Run `make test` here for verification and semantic replay. Run `make race CPU=3` for another timing run under the build tree. Run `make audit CPU=3` for the development seed.
