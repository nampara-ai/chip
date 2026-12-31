# Testing the checks

The fixed [trajectory test](orbits.js) enumerates architectural states using single steps of the earlier dense processor. It records the entire prefix and cycle where a visible event is absent. It compares translation factors, exact steady periods, earliest prefix, renewal extrema and replies around very large numbers of cycle copies. The explicit state key compares PC, registers, flags and RAM in order. This corrects a development error caused by JavaScript property order on image 432.

The 900 programs give 300 grouped and 600 renewal paths, 774 quiet cycles and 126 visible stops including 47 on a return. There are 398 paths with a surviving cycle below the final owner and 352 with a nontrivial PC factor. The dense reference took 321,836 instruction steps. The 20,298 replies include offsets above 2⁵¹². The [guards](guards.js) exercise snapshots, validation, cache eviction, simultaneous delivery, rejected proof paths and the original nonlinear Cascade examples.

## Supplemental compiler mutations

After freezing, [faults.js](faults.js) applied individual source substitutions to private in-memory copies and recorded a [first incorrect returned field](faults.json) for each of 22 faults. Compile failures or exceptions do not count as detection. The final witnesses all returned data. The clean probe set has 3,486 answers across 220 of the development images.

Two experiments changed the probe design. Skipping a redundant RAM assignment when applying multiple whole cycles preserved the correct result. The cycle begins and ends with identical RAM, including the untouched higher digits. This variant remains in the suite as an equivalence control. Deliberately flipping each assigned digit in that operation initially escaped 2,730 probes. The final full round can overwrite the affected digits before inspection. We added offsets of one, six, eleven and sixteen clocks after repeated complete cycles. A deadline of 2,506 clocks on development image zero now exposes the erroneous state. These extra probes belong to the disclosed development set. The two post-freeze samples retain their original scorers and outcomes.
