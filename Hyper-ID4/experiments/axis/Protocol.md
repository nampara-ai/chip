# Axis release protocol

Base the new branch on Lattice release 847b039bd1095e9055dce369f2311b3bdf41f245. Keep all inherited programs and evidence frozen. Publish the SHA-256 manifest covering the compiler, SDK, generators, measurement rules, build targets and tests to GitHub before drawing the evaluation seed. Verify the remote commit and file hashes. The generator families, public workloads, feedback from code review and development draws are available during design.

Draw the first seed with `python3 -c 'import secrets;print(secrets.token_hex(16),file=open("evidence/SEED","x"))'`. Keep the first draw, the recorded order and every failure. Run the three fresh pinned [timing processes](sdk/Timing.md) before the correctness lab. Save each raw JSON file. Use the first process as primary, both repeats as sensitivity, and report losses on individual panels. Evaluate the selector over all changed histories and the paid direct law on hidden receivers, plus the steady changed comparison separately. Timing thresholds never determine correctness.

Run [the campaign](sdk/Campaign.md) once on that key. Demand the registered positive coverage, declared connected controls, exact full states and first hits, oracle agreement and all fault checks. No compiler edits or redrawing in response to performance, coverage or oracle outcomes. If an instrument needs repair, retain the failed draw and disclose its scope. A change of engine starts a separate generation with new evaluation data.

Run the following controls as a condition of release.

* Rebuild the native workers, verify the inherited chain and replay Lattice. Test all 48 previous primary graphs on Axis against literal clocks at four bounded stops. Require all eight original tape refusals to be admitted and verify all sixteen scalar entries at three huge deadlines against the separate event merge. Require identical results on Lattice's twelve transfer graphs.
* Exercise [modular and graph tests](tests/coordinates.js), [ordered clocks](tests/calendar.js) and [session behavior](tests/policy.js). The ten [compiler mutations](tests/faults.py) must trigger explicit failing assertions or the superposition check. Require the [timing and policy faults](tests/sensitivity.py) to be detected as well.
* Reconstruct the primary timing ledger with JavaScript. Check and reprice all three with the independent Python reviewer. Recompute the deterministic evidence from a clean tree. New timings constitute a separate measurement.

After publishing the compiler, commission an independent workload family with a separate oracle, using public interfaces and mathematical documentation. Register its generator, scoring rules and hashes in a later commit. Draw a second fresh operating-system key only after that registration. Record both draws independently. All publication steps are on the Axis branch.

The tests provide finite evidence about the implementations and sampled workloads. The proofs in the SDK specify the family of semantically valid reductions. Wall-clock ratios apply to this host and protocol. Admission by an explicit solver, automatic dispatch, native work, proof construction, observation latency and complete session time are separate quantities.
