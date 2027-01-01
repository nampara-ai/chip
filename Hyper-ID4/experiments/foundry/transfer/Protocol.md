# Independent transfer protocol

Run `node transfer/check.js SEED` from the Foundry directory with the native module available. A seed is a nonempty string. The development seeds are `wren` and `falcon`. Freeze this protocol and generator before selecting a fresh seed. Keep the complete set of 64 draws, including any failures. An assertion or exception fails the campaign.

## Design

Each draw shuffles the sixteen RAM addresses and rotates a complete 256-byte ring by a random entry PC. Four random scratch digits and flags 3 form the guard. The first two RAM addresses hold a little-endian word. Add an odd byte modulo 256. The low addition's carry skips a one-clock correction for the upper digit. The eight new bits select eight forward branch ladders in shuffled order preserving bit order within each digit. A set bit takes a four-clock express path. A clear bit takes twenty clocks and applies three randomly addressed pairwise sums or differences, with a complement or doubling of the source in the last operation. Seven mandatory pair updates then cover all fourteen payload digits. Each updates the second digit using the first, and feeds the result back to update the first. Two selected pairs apply complement or doubling to the feedback term. Every update has the form y plus or minus a function of a distinct x. Subtracting the change in reverse order recovers every input, preserving all fourteen digits of information across any number of returns. Eight final instructions restore the guard.

For old control q, stride s and new control v, one return costs

`240 - carry((q & 15) + (s & 15)) - 16 * popcount(v)`.

The 14-byte header costs 13 or 14 clocks. Mandatory updates take 58 clocks. All 256 control words occur once per lap because s is odd. The extrema are 112 and 239 clocks. One lap costs `256 * 176 - 16 * (s & 15)` clocks. A separate arithmetic model supplies payload and timing predictions.

## Pass criteria

Require raw inference of both silent and observed boards with native-law execution. For every phase check one full transition from a new payload against the scalar model and Dispatch dense execution through the first PC return. Compare every matrix entry to zero and unit-vector evaluations of the scalar model. Check the entire controller permutation, first publication data, explicit read and write masks and exact costs. Check long silent execution across multiple laps against dense execution. Check a large exact return count and a clock deadline inside the next return against a separate model using a powered lap matrix and dense execution of the residual. Use 193-bit lap counts. Flip one payload bit and check the long return again against the model. Require distinct final states.

Each observed board has one target control assignment at a delayed phase and two simultaneous published channels. Test both interior and return publications across the draws. Compare deadlines one clock early, on the hit and one clock late against dense execution. Check the return-budget query covering the hit. Require exact states, public masks, stop status, elapsed clocks and consistent work accounting.

Change the first shift and carry test into a payload load and zero test. Demonstrate timing dependence on each of three independent RAM digits through dense executions from paired entry states. Require discovery refusal on every mutant. Compare an ordinary fallback deadline with dense execution.

All code uses the public Foundry interface, ID4 semantics and Dispatch's dense interpreter. The generator supplies raw ROM bytes and entry states. The experiment assesses this family and its mutations. It supplies empirical coverage within the documented fragment.
