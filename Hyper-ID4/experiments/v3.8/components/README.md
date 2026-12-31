# Automatic discovery of periodic components

This development test uses [the earlier fixtures](../../v3.7/unseen.json). All cases were available during development. The new post-freeze blind campaign has a separate generator and scores. The compiler receives the assembled ROM bytes alone.

## Reproduction

Run from Hyper-ID4 with GCC, Python 3.12 and assertions enabled.

```sh
d=$(mktemp -d)
gcc -std=c17 -Wall -Wextra -Wpedantic -Werror -O2 -I. experiments/v3.8/components/matrices.c -ldl -o "$d/matrices"
"$d/matrices"
python3 -B experiments/v3.8/components/check.py > "$d/results.jsonl"
cmp "$d/results.jsonl" experiments/v3.8/components/results.jsonl
```

[matrices.c](matrices.c) enumerates all binary matrices of dimensions two, three and four and every seed. Every orbit is traversed to a repeat. The checker verifies the transient, the minimum cycle, the individual component periods by direct iteration, their XOR and each affine block start for every divisor of the period. There are 1,052,736 cases, including 493,336 with a transient, and 4,896,270 block starts. Two separate controls exercise a witnessed and a missing conditional write on a four-state orbit. Two 32-bit controls exercise period 32 with a repeated primary factor and a nilpotent map with transient 32 and zero steady word.

[check.py](check.py) screens the earlier 28 assembled ROMs. Two have nonlinear transitions and two have fixed return costs. The 24 remaining variable-price linear cases are passed to the JIT. Each process has a timeout. The [independent reference](verify.c) uses the archived lane order, feedback mask, probe definitions, initial word and period. It advances the word one return at a time, verifies the first recurrence of the starting word and charges the branch probes directly. It records checkpoints every 4,093 returns starting at the second header visit to account for lagged probes.

The JIT test appends a test-only accessor to its temporary C translation unit. The accessor exposes the generated prefix and projected-word tables. It does not participate in constructing or querying them. The reference compares every table entry, all segment charges and the total lap. The previous [correlation experiment](../clock-lab/correlation/README.md) supplies a second total for the 19 cases it accepted. Both reference calculations share the historical fixture specification.

For a long clock query, the verifier divides by the reference lap and steps forward from the reference checkpoint to the final complete return. It reconstructs the previous three input words using the lane recurrence and runs the ordinary ISA from that starting RAM through three complete returns and the final partial return. This works for these fixtures because the ordinary lanes evolve independently of history, the saved lag digit is replaced each return, surviving register values are either refreshed or invariant from setup, and the arithmetic overflow flag stays clear. The checker asserts the reconstructed RAM at the stopping header. Short queries and altered-state queries are checked by direct scalar execution.

For each accepted ROM, reset stops include the first 513 clocks, a billion, a trillion, the unsigned 64-bit maximum, 256 arbitrary 64-bit requests and 768 requests around selected segment boundaries. The checker verifies analytical debits against the independent clock formula. It also checks 256 split calls, 128 perturbed starts with input flags, RAM and register changes, and the zero core at the maximum budget. Two control queries bracket corruption of one prefix and replacement of one checkpoint word. Both faults must change the returned state in their respective trials. A separate million-clock setup call forces the index with an explicit query hint and checks activation. Counts include repeated budgets, and exclude that setup call and the two corrupted executions.

## Development results

The [record](results.jsonl) contains every attempted ROM, including the three without a component plan. The planner accepted 21 of 24 variable-price linear programs. The 21 complete traversals cover 3,698,242,393 steady returns in total. The verifier checked 161,522 segments and 40,467 state comparisons. All 42 injected faults caused a disagreement. On the largest example, the compiler derived four independent contributions, 27,559 returns per block, 131,071 blocks and affine rank 17. The price of one complete steady orbit of 3,612,185,689 returns was 543,633,946,192 guest clocks. The period counts entry-to-entry returns, so the CPU setup is charged separately.

Two accepted examples lie beyond the previous 19 generator-level successes. A lagged 24-bit fixture has a large primary factor with order 4,194,303. A 2,049-return block lowers the varying rank to 11. A paired 24-bit fixture has a single primary factor with order 1,398,101. It admits 683-return blocks of rank 11. The affine span criterion handles both cases.

Of the three misses, one has a large unsplit factor and two have 33 projected dimensions including the lag. An arbitrary start that misses the generated index within the bounded probe window runs the native kernel from the unchanged input. Long direct execution on an unrelated orbit may still be expensive. Clock accuracy and automatic discovery have distinct scopes.

## Proof details

For a linear return matrix A and a seed x, make the first linear dependence among x, Ax and succeeding columns monic. This gives a least relation p. If p is X^a times q with q odd, the transient is exactly a. Every eventual recurrence at time b and period d makes X^b times (X^d + 1) a multiple of p, so b is at least a. Multiplication by X is invertible modulo q, proving a finite period after a steps. A vanishing steady word has q equal to one and period one.

Trial division in increasing polynomial degree removes each distinct irreducible with its full multiplicity. For a primary factor g = f^e, let c = q/g. Modulo g, c is a unit and there are (2^deg(f) minus one) times 2^((e minus one) deg(f)) units. Raising c to the number of units minus one gives its inverse. The projector c times this inverse is one modulo g and zero modulo every other primary factor. The sum of the projectors is therefore one modulo q. Applying them to the steady word gives independent contributions with exact XOR reconstruction.

The order of X modulo f divides 2^deg(f) minus one. The period polynomial X^d + 1 for that odd order d has simple roots. Repeated squaring doubles multiplicities, so the order modulo f^e is d times the least power of two at least e. The joint period is the least common multiple. The compiler independently checks each component return and verifies the steady seed at the joint period and every prime-divisor exclusion using powers of the original matrix.

For each candidate divisor m of the joint period P, the components fixed by B = A^m contribute an origin y. Let z be the XOR of the other contributions. Eliminate z, Bz and succeeding columns to get a basis U and a compressed recurrence D satisfying BU = UD. Each block starts at y XOR Uh. The [clock study](../clock-lab/README.md) gives the parity expansion of the integer clock table. A contribution for parity u at offset i has the same bin as in the linear case, with its sign multiplied by the parity sign of the observed bits of A^i y under u. Summing these weighted signs by the integer Walsh transform gives every cumulative block charge after exact division. The runtime verifies that advancing each basis column by m steps produces the declared successor, that y is fixed, that every checkpoint is unique and that the cycle closes. See [the SDK](../../../sdk/Exact.md) for selection and memory limits.

The maximum sum of absolute unnormalized contributions is bounded by 2^18 offsets times 2^10 price coefficients times 2^10 price cells times 256 clocks, namely 2^46. Every butterfly combines disjoint partial sums. All signed accumulators fit in 64 bits. One lap costs at most (2^32 minus one) times 256. Since each return costs at least one, the number of affordable returns fits the unsigned budget. The query divides before adding an offset and reserves enough clocks to execute a terminal suffix. This keeps the accounting valid through the unsigned maximum.

A conditional write event containing a visited cube fixing at most two bits has a sufficient indicator of degree at most two. Pulling it through a linear map preserves the space of square-free polynomials of degree at most two, of dimension D = 1 + w + w(w minus one)/2. The sequence of indicator values therefore obeys a recurrence of order at most D. A run of D zeros would force all future values to vanish, conflicting with the witnessed write on the periodic orbit. The generated query leaves at least D + 1 complete traversals for the native kernel when held outputs exist, and at least one otherwise. Each held field is then refreshed and the final return materializes all scratch fields. Failure to find a sufficient witness rejects the plan.

## Sanitizer controls

AddressSanitizer and UndefinedBehaviorSanitizer passed the full matrix test and archived cases 00, 01, 12 and 19. The latter include a singular map and a lagged transient. They cover 4,295 segments, 7,708 state comparisons and 8 negative controls. The four cases are a development subset. Leak detection was disabled. This reproduction instruments the host, the independent verifier and the generated shared objects. Run inside a subshell from Hyper-ID4.

```sh
(
set -eu
d=$(mktemp -d)
export ASAN_OPTIONS=detect_leaks=0:halt_on_error=1 UBSAN_OPTIONS=halt_on_error=1
f='-O1 -g -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer'
cc=$(command -v gcc)
printf '#!/bin/sh\nexec "%s" "$@" %s\n' "$cc" "$f" > "$d/gcc"
chmod 700 "$d/gcc"
"$cc" -std=c17 -Wall -Wextra -Wpedantic -Werror -I. $f -no-pie experiments/v3.8/components/matrices.c -ldl -o "$d/matrices"
"$d/matrices"
"$cc" -std=c17 -Wall -Wextra -Wpedantic -Werror -I. $f -no-pie experiments/v3.8/components/verify.c -ldl -o "$d/verify"
cd experiments/v3.8/components
PATH="$d:$PATH" CHECKER="$d/verify" python3 -B - <<'PY'
from check import *
import os
a=json.loads(Path('../../v3.7/unseen.json').read_bytes())
r=[json.loads(l)for l in Path('../clock-lab/correlation/results.jsonl').read_text().splitlines()]
for i in [0,1,12,19]:
    print(a[i]['name'],flush=True)
    subprocess.run([os.environ['CHECKER']],input=entry(a[i],r[i]),text=True,check=True,timeout=120)
PY
)
```
