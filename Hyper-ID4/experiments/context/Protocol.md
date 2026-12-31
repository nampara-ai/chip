# Context freeze and sampling protocol

Parent [Feedback](https://github.com/nampara-ai/chip/tree/e7ee789904103fd0fead92dc401cc82ebc72a18f) has tree 40739c0c845bf7646e570d6a254b0890d4c0fe99. Keep its complete directory unchanged. Verify the parent and commit the compiler, proofs, development tests, calibration and all three executable sampling protocols before drawing any fresh seed. The all-zero seeds are development controls.

Draw one separate 256-bit operating-system seed per [handoff](lab/Protocol.md), [decoder](rank/Protocol.md) and [timing](bench/Protocol.md) study. Retain each seed and all outcomes including failures. Check byte uniqueness within and across the generated samples. The families and harnesses are known in advance. The sampled bytes and deadlines are held out. Sampled correctness says nothing about the uniform distribution on all possible ROMs. The timing session runs on one pinned CPU separately from the other studies.

Any change to the compiler requires preserved evidence, another freeze and fresh samples. Document supplemental diagnostics separately. Replay on a clean archive, including all content manifests. The developer controls the sampling environment and system clock. Local commits, seeds and digests support reproducibility and review. They provide no external timestamp attestation.
