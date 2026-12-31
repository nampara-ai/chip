# Fresh projected-state draw

Freeze this protocol, the [generator](draw.py), the [runner](run.js), the portable compiler and its executable dependencies before drawing 32 fresh bytes locally. Use the stored seed as 64 hexadecimal digits. Development uses a separate all-zero seed. The distributions are known. The sample choices lack independent custody or timestamp verification. Keep the command output, including any failures. Timing has no acceptance threshold.

The Python process generates 76 networks. It sends descriptions, initial states, deadlines and preflight markers to the Node process. Expected answers stay in Python. Use the [legacy synchronous routing oracle](../../dispatch/lab/campaign.py) with the [scalar Python CPU](../../../reference/ID4-3G/verify/id4.py). This source tree predates the projected compiler. Count each active wire once before delivery, derive every payload from the unmodified post-instruction source, then resolve all target assignments, XORs and additions. Preserve the declaration order of firing counts. The Python oracle steps one instruction per device per clock except for the exact digit formula below.

## Memory of past updates

Build twenty configurations with one or two devices. Each ROM repeats a rotated 16 or 32 byte tile. Vary the rotation, padding, direction, odd operand, RAM locations, history depth from one to five and pulse value. One tile takes exactly its byte length in guest clocks.

Each tile first moves a history buffer down from highest to lowest index. It then adds or subtracts the constant R1 from RAM digit zero of the **logical** buffer and stores the new result. The physical addresses are sampled without replacement within each device. The arithmetic output is copied into R2 and R3 before the store. The unconditional store transfers the result to a separate output digit on the next device, which may be the same device. A second link counts visits to a selected result and applies a zero change. Every input contains arbitrary initial register, flag and RAM values with the odd-operand restriction.

Let x be the initial head and d the signed step. After m tiles the head equals x plus md modulo sixteen. History position j contains the head at time m minus j if m is at least j. For a shorter history it contains initial digit j minus m of the buffer. For positive m the final ALU result determines R0, R2 and R3. R1 stays unchanged. The scalar CPU module's separate signed-value ALU reference computes flags from the previous head and operand. Program location advances by the tile length times m modulo 256. Each sink contains its predecessor's head. The odd step permutes sixteen residues in sixteen visits. Thus a pulse fires once per complete block of sixteen and once more exactly when a direct scan of the remainder finds it. Reconstruct every device at the last full tile boundary, then apply ordinary synchronous stepping through the partial tile. Use Python integers throughout.

Test twelve requests per configuration. Compare the closed form with individual stepping on seven short budgets including the randomly offset preflight above 8,191 clocks. Exercise deadlines on both sides of two to the thirty-second power, a random long budget, and both the portable maximum of two to the forty-eighth and the preceding clock. Each mode must fold work on preflight before the large queries. Forced projection must execute generated work on preflight and must execute generated and folded work on all five large calls in every configuration. At preflight require the inferred width to equal the tile length, the recurrent state to have four bits per device and the history to equal the generated buffer depth. These dimensions are checked in Python after execution.

## Ordinary instruction runs

For each of seven families generate eight configurations with eleven episodes each. Exercise initial states, arbitrary cuts, re-entry from a previous answer, register edits, RAM edits and changed flags. Check zero deadlines. Every nonempty step in this part uses the Python CPU.

* Balanced branches visit two conditional diamonds per tile with joined stores. Mixed incoming assignments, XORs and additions target the same digit. Multiple matching watch bits can activate the same wire.
* Absolute observers inspect the high PC nibble and can send it as a payload. This makes physical location relevant even on a tiled ROM.
* Backward jumps return to the entry of a nine-byte loop in a random surrounding image. Some entry addresses force wraparound.
* The three-digit conditional carry chain traverses a variable number of instructions, updating its least digit by one and propagating on zero. No query reaches its complete count period.
* Public masks include simultaneous bits zero and 63. A high-bit route can coincide with a public stop. Half of the configurations initially defer the first public store until the seventh update.
* Near-periodic images change one arithmetic opcode in a later tile. A short-prefix guess of translation symmetry can fail.
* Unequal paths insert a one-clock difference in the first conditional branch and allow device phases to drift.

Require the synchronous references to exercise wraparound, simultaneous publishers, high bits, public stops on the deadline, overlapping triggers, conflicting assignments, all three write modes together and PC transfers. These families admit conservative execution when the compiler cannot prove a projection. Require some generated work on each of the balanced branch, backward jump and public families.

## Comparison and controls

Run both forced projection and automatic execution on every case. Alter caller-owned descriptors after compilation and verify the original behavior. Require unchanged state inputs, immutable returned results across split calls and exact composition across a separately chosen interior cut for every budget from two through 65,536. Stop the split composition on a public event even when it lands exactly on the cut. Check every state field, elapsed time, all masks and every wire count. Require nonnegative integral work counters and complete work accounting with equality in the absence of replay.

On the final call of each configuration under each policy inject wrong time, absent work, one corruption in each state field, an inverted high hit bit and wherever applicable a reassignment of one active transfer to another wire preserving the total. Require the comparator to reject each. These controls measure the comparison procedure's sensitivity. Archive deterministic forced-policy work totals per family plus hashes of normalized inputs and reference answers. Automatic policies may vary in work choices. The output hashes include all full-state and per-wire results.
