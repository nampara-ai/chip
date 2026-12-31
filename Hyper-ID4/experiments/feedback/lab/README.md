# Coupled RAM results

After verifying the [freeze manifest](../FROZEN.sha256) at `6b544bd`, we drew one [256-bit seed](SEED) from the operating system. The [protocol](Protocol.md) and [generator](generate.py) were fixed before sampling. The authors controlled the draw. The program instances were new and the six generator families were known. The [first result](results.json) retains input, expected and actual answer digests, profile diagnostics, observations and control counts. Replaying that seed reproduced the record byte for byte.

**All 2,440 direct replies on 60 distinct ROMs matched.** The groups path answered all 2,320 requests on the 48 positive programs. All twelve controls went through fallback. The preflight suppressed zero requests.

| Family | ROMs | Replies | Wide replies | Inverse checks | Split checks | Peak probes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 8 | 424 | 80 | 184 | 32 | 6 |
| Stores | 8 | 360 | 80 | 120 | 32 | 6 |
| Mixed | 8 | 360 | 80 | 120 | 32 | 6 |
| Triples | 8 | 360 | 80 | 120 | 32 | 6 |
| Irregular | 8 | 360 | 80 | 120 | 32 | 5 |
| Public | 8 | 456 | 80 | 168 | 0 | 6 |
| Controls | 12 | 120 | 0 | 0 | 0 | N/A |
| Total | 60 | 2,440 | 480 | 832 | 160 | 6 |

Two register and memory profiles per positive program exercised 96 starting configurations. Every quiet profile included both a round count and a deadline above 2¹⁰⁰. All 256 public replies with a visible event agreed through simultaneous delivery, including both public bits and the earlier digit's update. First-public deadlines ranged from 16,381,613 to 29,833,349,247 guest clocks. Triples exhibited local transients up to 47 activations and local periods up to 1,795.

The [Python reference](truth.py) used independent generator semantics and binary lifting. It checked 35,072 sampled local activations with the scalar CPU. Complete short comparisons covered 1,048 requests and 143,556 scalar instructions, including 1,041 simultaneous mixed writes. The [scorer](study.py) rejected all 1,584 deliberately altered replies. The long checks share the decomposition into groups and the digital instruction specification. The [Node driver](run.js) supplies actual ROMs, device contracts and queries to the compiler. The Python side retains the known group structure.

## Direct causal evidence

In Full program zero, profile zero, the first two logical digits began at (11, 1) or (11, 15), with every other input identical. After one return, the earlier digit was one in the first run and zero in the second. By the third return, the later digit's store count was one in the first run and two in the second. Changing a later digit altered the earlier state and then changed the later digit's own execution frequency.

These paired interventions worked on all sixteen Full profiles. The earliest count divergence occurred at return two and the latest at return eleven. Each intervention had an independent scalar check. In the original unmodified profiles, at 2⁴⁰ rounds the eighth group received 27,482 through 5,701,744 visits. Every profile closed its RAM orbit after exactly 2⁶⁴ rounds.

## Why a genuinely coupled pair can have full period

Consider one pair in the Full family. Let f(x) = ((x XOR m) + 3) mod 16 and g(y) = ((y XOR m) + h) mod 16, with m even and h odd. The machine updates x on every activation. A carry into the fifth bit enables y. On the y store a wire conditionally toggles the low bit of the earlier x. The predicate requires the new x to be zero or one and bit one of the new y to match a fixed polarity. A y carry enables the next group.

**Each individual permutation is a single cycle.** Modulo two both functions flip the low bit. Suppose the lower j bits run through all 2ʲ values once. The next bit toggles according to the mask bit, the addend bit and the carry from the lower j bits. The fixed contributions each occur an even number of times. XOR permutes the lower j coordinates, so the number of carries equals the addend reduced modulo 2ʲ, an odd number. The next bit flips over one lower cycle. Induction gives a single 16-cycle.

**Examine only the carry events of x.** At such an event let z be the new x before feedback and let v be the newly computed y. The possible z labels are zero, one and two. Following f to the next carry through these labels gives a three-cycle Q. Feedback acts by the transposition S exchanging zero and one, or the identity. Consequently one event sends the pair (z,v) to

    (Q S^b(v) z, g(v)),

where b(v) is one when bit one matches the prescribed polarity. Modulo four XOR by an even mask adds zero or two, so g advances by an odd constant. The bit sequence is 0011 up to cyclic rotation. The label product over four events is conjugate to (QS)²Q². The odd permutation QS of three symbols is a transposition. The product is therefore a three-cycle. After sixteen events the second digit returns and the label product is the fourth power of this same three-cycle, again a three-cycle. Exactly 48 events return both coordinates. This exhausts all 3 × 16 carry configurations.

For any fixed v, the three post-feedback starting labels still exhaust zero, one and two. The arcs of f from these labels up to, and excluding, the next such label partition its sixteen states. The corresponding activation-boundary pairs therefore visit all 256 (x,y) values once per joint cycle. Of the 48 y updates, sixteen toggle x because two labels and eight values of v qualify. Each y input occurs three times and h inputs carry, giving 3h continuations in a nonterminal group.

**The joint map is nonlinear.** Fix y and vary x. The next y equals g(y) for three choices and y for thirteen choices. These two values differ. Any output bit distinguishing them takes value one either three or thirteen times. An affine Boolean function on four inputs has weight zero, eight or sixteen. An affine map between additive residue groups also has equally sized nonempty fibers. The observed split excludes both representations on the two nibble coordinates.

**The joint RAM period is 2⁶⁴.** Each group consumes an odd number of predecessor events per predecessor period. Returning a 256-cycle after k such periods requires 256 to divide k. Adding the group multiplies the joint period by 256 and restores an odd number of forwarded events over the enlarged period. Induction through eight groups gives the least RAM period of 256⁸ rounds.

## Additional counting check

For zero-based group j, a full RAM period supplies mⱼ = (3h)ʲ × 256^(8−j) visits. Write eⱼ = 3h if j < 7 and zero at the terminal group. Over 256 visits the processor executes 256 five-clock x bodies and 48 five-clock y bodies. Each of 208 x exits pays 2j + 1 return jumps. Each of 48 − eⱼ y exits pays 2j + 2. Thus the group's total charge over a whole RAM period is

    (mⱼ / 256) [5(256 + 48) + 208(2j + 1) + (48 − eⱼ)(2j + 2)].

Its x-store, y-store and feedback counts are respectively mⱼ, 3mⱼ / 16 and mⱼ / 16. The [supplemental verifier](periods.py) reconstructs the inputs, sums these formulas directly and compares the balances and returned RAM against the compiler and the archived clock charge. This extra check was added after freezing. It reuses the Full samples. Its [record](periods.json) lists the charge and feedback count by input profile.

Across the sixteen Full profiles the joint RAM cycle cost 143,178,132,431,733,304,992 through 159,463,651,751,931,325,344 guest clocks. These cycles contained 1,255,948,530,102,923,728 through 1,398,803,962,736,239,696 backward toggles. Every predicted balance and clock charge matched.

Run `make check` here for the main replay. Run `python3 -B periods.py | cmp - periods.json` for the supplemental check. The scripts use Python 3.12 and Node 24.
