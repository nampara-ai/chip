# Native selection trial

Use the sixteen fixed catalog requests and two additional long requests from the previous [event timing archive](../../hierarchy/bench/results.json). Keep the supplied observations, initial states, exact deadlines, full expected states, first matching clocks and masks. The observation itself may specify the desired target, as in a breakpoint. The generated code accepts the ROM and observation only. All comparisons check the first hit.

Build [engine.c](engine.c) with GCC C17 at O3 for the current CPU. The [generator](emit.py) accepts a JSON list of images. Each has a hexadecimal rom field and an optional watch array containing a state mask, state value, opcode mask and opcode value. A state lists RAM, registers, PC and flags, in order. Emit an aot.h file and enable ID4_AOT during compilation to include the resulting code. The benchmark driver includes the source to select bundled and general code in the same binary. Report elapsed generation and compilation of the entire harness separately. A code bundle is an optional ahead-of-time deployment choice.

Measure these five configurations on one pinned CPU.

* Direct invokes the generated monitor through a function pointer with no runtime routing.
* Register takes the predecoded native engine on arbitrary images.
* Adaptive uses that same general engine and enables symbolic promotion.
* Bundle runs the adaptive selector with precompiled monitors available for exact ROM and observation matches.
* Prior invokes the frozen hierarchy AUTO evaluator including its scalar fallback.

Every adaptive forecast is one use. The first round measures one call including dynamic construction. Five warm rounds each use the smaller of 65,536 and the ceiling of 2,000,006 divided by the reference elapsed clocks. Rotate the method order by one each round and image. Retain the warm median of per-call batch means, the initial cost and the total of all six rounds for wall and thread CPU time. Store answers inside the bracket and validate all results outside. Exclude harness building, validation, shared task and ROM input preparation and disposal from query totals. Access to prebuilt machine code is free during those measurements. This is a single interleaved run. Treat small differences as noise.

Freeze the implementation and both drivers before choosing a fresh hexadecimal seed of sixteen digits. Test all 256 opcodes, all flag patterns and 256 nominal register operand pairs each against the scalar ISA. Aliased operands and instructions that ignore the pair yield repeated architectural inputs. Use the seed for 128 arbitrary byte arrays with changing watches, arbitrary states and edge cases. Repeat in release and address plus undefined behavior audit builds. The timed driver also cross-checks 128 randomized starts and observations per generated entry before its measured rounds. A changed byte with a stale image hash must miss the binding. Recheck saved work identities and inject thirteen deliberate record corruptions.
