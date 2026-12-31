# Independent C17 trace checks

This supplemental verifier runs the [original processor instruction function](../../../include/id4_state.h) from the repository. It reuses both disclosed seeds. [Input preparation](inputs.py) reconstructs all 92 images and verifies byte uniqueness across the studies. The [emitter](emit.js) passes the actual ROMs, watch and wire descriptors, starting states, compiler certificates and endpoint pairs to [C](check.c). The generated text stream is a trusted local fixture. The code implements the observation and delivery order separately, using a snapshot and three passes for set, XOR and addition.

## Local rows

The 80 positive images each have two input profiles. The verifier executes every proposed row in each certificate using the real opcode bytes. The 16-digit method passes the previous handoff vector into the next stage and demands equal outputs across all continuing inputs. For grouped feedback it replaces unrelated RAM with varying data. It checks first return, successor PC, known register values, defined and preserved flag bits, RAM, publication presence and every wire count. Actions after a public event remain hypothetical during this row check. Endpoint checks below enforce the actual stop.

Each renewal row gets sixteen different scratch assignments. Each group row gets four. These samples vary incoming R0, flags and outside RAM. The [independence proof](../Proof.md) covers unexamined scratch combinations. The checker shares the digital ISA and the row boundaries furnished by the compiler. Its role is to check those proposed values by execution.

## Endpoint windows

All profiles, including refusals, have short calls checked from the supplied initial state. For long queries the driver requests pairs of absolute deadlines, taking the difference in counts and clocks. C executes the entire interval from the first returned state to the second. Earlier prefix errors shared across endpoints can cancel in this check, which is why the separate Python references check absolute answers.

The first development pass sampled disjoint windows that reached zero public stops. A required coverage check caught the omission. The final driver adds windows starting one, eight, 128 and 511 clocks before each predicted public event, requesting one clock past the event. C must observe it at the exact time with all simultaneous bits and post-delivery values.

## Results

Both release and AddressSanitizer plus UndefinedBehaviorSanitizer builds produced [the same record](checks.txt). Leak detection was disabled. Each checked 310,272 table rows with 1,437,696 row executions, 4,214 windows, 128 actual public stops and 21,271,265 scalar clocks. The [negative controls](damage.py) alter 61 individual fields of the first window and first row. Each must fail at the affected location. A rejection at a later truncated input would fail the control.

Use `make check` here. Generated images, stream and executables stay under the product build directory. These runs measure correctness. The [timing study](../bench/README.md) uses the JavaScript engines.
