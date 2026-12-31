# Feedback across sixteen RAM stages

[Preregistered derivation](Protocol.md) · [Preserved seed](SEED) · [First result](results.json) · [Compiler](../web/feedback.js) · [Python oracle](distance.py)

At freeze `6b544bd` the compiler and six study files passed [manifest verification](../FROZEN.sha256). We then drew one 256-bit seed from the operating system. Replaying the first sample produced the same record byte for byte. The authors controlled sampling and specified the generator families before seeing these instances.

## Results

**All 2,048 replies matched on 32 distinct ROMs and 64 profiles.** Every board placed sixteen RAM digits in shuffled order, wrapped the PC at address 255 and included feedback from the last digit to the first. The previous Cascade compiler refused every profile. Feedback used its renewal method throughout. Each family contributed 512 replies, including 288 arbitrary-precision calls. Quiet queries reached targets above 10¹⁰⁰.

| Family | Programs | Profiles | Smallest period in rounds | Largest period in rounds |
| --- | ---: | ---: | ---: | ---: |
| Bridge | 8 | 16 | 18,446,744,073,709,551,496 | 18,446,744,073,709,551,496 |
| Store | 8 | 16 | 108,140,970,697,933,364 | 1,118,804,971,044,230,124 |
| Mesh | 8 | 16 | 297,184,862,901,755,064 | 4,832,694,257,888,027,624 |
| Public | 8 | 16 | First visible event | First visible event |

The sixteen Bridge profiles all gave the predicted 2⁶⁴ − 120 rounds and 118,059,162,071,741,129,616 clocks. We also checked each quiet profile's earliest full-state recurrence by testing equality a period later and inequality at the preceding boundary. The largest measured transient lasted 29,732,635,861,362,745 rounds.

All 276 requests reaching a public event stopped on the first visible store. The latest one occurred on clock 501,332,446,594,768,987, in round 78,157,883,400,057,572. Bits 15 and 63 fired together. The result includes the transfers delivered on that instruction. The largest query traversal inspected 379 summary nodes.

## Evidence of causality

On every profile we disabled the last-to-first feedback operation during a separate scalar experiment. A witness in Bridge image zero, profile zero, illustrates the effect. With the first fifteen digits at their triggers and the last digit zero, the terminal round left the first digit at four. Disabling that wire left it at zero. Every other architectural field agreed immediately after the terminal round. The next activation of the second digit came twelve rounds later with the wire active and sixteen rounds later with the wire disabled. All 64 interventions changed the future activation time. Public observations were muted for these interventions.

## Scope and cross-checks

The Python calculation derives an additive distance to a marker from the declared program family. It uses no compiler tables. For this sample, the reference requires full local cycles and unique continuation values. The processor also accepts other shapes. The shared assumptions include instruction semantics, digital delivery order and synchronization at the declared gates.

The instrument checks covered 15,424 terminal cases over 818,544 instruction steps. They exercised 50,848 instances of simultaneous assignment, XOR and addition. Another 704 short replies received full scalar comparisons across 49,683 clocks. Every one of 1,536 modified answers was rejected. Exact cost residual extrema and rates agreed on all 64 profiles. The public profiles' extrema refer to hypothetical uninterrupted execution.

Use `make check` in this directory for the primary replay. Use `make dev` to run the disclosed development seed separately. Both use Python 3.12 and Node 24. Generated files go into the product build directory.

## Supplemental direct clock inversion

[Python implementation](direct.py) · [Second check](direct.json) · [Replay](direct.mk)

After freezing the compiler and recording the seed in this directory we tried a second way to read the distance tables. This check reuses the same ROMs, tables and scalar instruction helper. Its additional budgets deliberately target store instructions near the beginning of execution and after more than 2¹⁰²⁴ complete laps. Treat these as checks of the derivation on the disclosed sample.

Take the distance potential from [the protocol](Protocol.md). For each digit, sort its sixteen entries by the clock coordinate. Their order agrees with descending progress toward the trigger because each transition has strictly positive charge. The full table depends only on the image and invariant register parameters. For a given request, clamp to the first public clock if applicable. Use the initial clock distance to the all-trigger marker and divide any excess by the lap cost. Handle the marker's own outgoing round separately before starting from the restart vector. A target inside that outgoing round belongs to the preceding marker with its partial instruction count.

Descend from the last digit to the first with the remaining clock distance R. A seed digit still within R keeps its lower seed. Otherwise let u and fᵢ(u) be consecutive inputs straddling R, found by an ordered lookup. The local clock-rank gap between them pays for one terminal round followed by the time spent bringing the lower digits back to their triggers. Let g equal the clock rank of u minus R.

* If g is smaller than the terminal round's charge, the target lies inside it. Record g as the partial instruction count. Increase R by g to recover the complete boundary and select u.
* Otherwise the terminal round has completed. Select fᵢ(u).

When the selected digit differs from its seed, the predecessor determines its lower seed and the last completed terminal update so far. Subtract the selected local clock rank, then descend to the next lower digit. A later selected update replaces the recorded last writer. An exact boundary at every following level prevents a second partial round. The final writer gives R0 and flags. Subtract distance vectors, adding wrap charges, to recover the complete round count, elapsed time and wire totals. Execute the recorded instruction suffix with the earlier scalar CPU.

This decoder takes at most sixteen local searches over sixteen sorted entries. Large integer operations, setup and suffix instructions retain their separate costs. The frozen compiler uses its own weighted grammar. The Python decoder here is a supplemental reference for this narrower family.

All 7,760 deadline comparisons agreed with the processor. These included 2,592 completed requests beyond 2¹⁰²⁴ clocks, 7,342 partial rounds and 1,221 visible stops. The 1,152 original clock targets also agreed with the preregistered reference's bisection. A direct replay uses `make -f direct.mk check`.
