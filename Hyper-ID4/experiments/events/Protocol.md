# First observable instruction study

The parent is the Hyper-ID4 v3.8 tree 9c564670274fac1ec0b35a044c75712f08b0c9af. This study lives alongside its frozen SDK. It changes no v3.8 product code. The engine receives an immutable ROM and a set of masked instruction and post-state watches. Discover the earliest positive guest clock with at least one match, and report the state and all ties at that clock. Otherwise report the state at the inclusive deadline, including a zero deadline. Tests compare all architectural fields. Inputs from other components are barriers. They can change any field on resumption.

## Order of work

Complete development controls and commit the engine, scheduler, independent generator, scalar model dependencies and this protocol before taking a fresh random seed. The [blind protocol](blind/Protocol.md) specifies the draw and evidence. Freeze the inputs with SHA-256 paths relative to the product. Keep this record and draw even if a case fails. Changing compiler code requires a new freeze and a new trial. Holdout cases are selected by the separate generator author. The engine author has access to the study design. Earlier development tests use published images or purpose-built fixtures.

## Performance controls

Measure the complete sixteen-image v3.8 corpus. From reset, use the entire instruction and resulting state at step 1,000,003 as a single equality watch. Ask for the first such occurrence by 1,000,003. Retain earlier occurrences. Report the actual elapsed guest clocks. Also test a store to digit six on the long carry and borrow images from all-zero and all-one RAM respectively, with a 100,000,000 clock deadline. Measure a maximum-budget endpoint separately on the arithmetic witness in Distant.md.

Measure the reusable plan against a simple host interpreter checking the same watch each step. Independently run the unmodified v3.8 native JIT with skipping disabled and the v3.8 exact engine given the already established stopping time as endpoint controls. Their job excludes event discovery. Omit native and scalar replay of the maximum horizon. Check the outputs before accepting timing results. Report plan and JIT construction separately. Record first and repeated calls. Alternate measurement order across five warm samples and report the median. Charge one construction when discussing a single call. Keep raw timings. Use a single logical CPU and one OpenMP thread. Record the CPU and compiler. No timing thresholds decide correctness. No analytical clock count is a native rate.
