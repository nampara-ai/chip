# Exact first passage through an instruction trace

## Observable boundary

Let $x_i$ be the state after $i$ instructions and $b_i$ the byte fetched at the PC of $x_{i-1}$. Watch $j$ checks equality on a chosen subset of bits of $(b_i,x_i)$. Let $H_i$ be the bit set of all matches. For inclusive deadline $D$, the first event is at the minimum positive $i$ through $D$ with $H_i$ nonempty. If this set of times is empty, return $x_D$ and zero hits. For $D=0$ return $x_0$ unchanged. Each invocation starts at a fresh boundary. A true level condition can match again on the next clock.

This model observes instruction execution, including a repeated store that leaves RAM unchanged. It can express post-state breakpoints, watched opcodes and conjunctions of both. It assumes a fixed ROM, no input changes inside the interval and a closed model of every relevant side effect. The caller supplies scheduled input times as deadlines and handles interaction at the stop. Architectural equivalence concerns the digital processor at instruction boundaries. The contract leaves intra-instruction electrical signals outside the model.

## Representation

Fix the program counter at a candidate header. The other 84 bits are Boolean variables in order of increasing RAM bit, packed register bit and flag bit. The compiler represents functions over those bits with shared ordered binary decision diagrams. Two terminal nodes denote zero and one. A node chooses a child according to one input bit. Each nonterminal child tests a strictly later bit. The unique table compares the entire triple of bit number and both children. Identical children collapse to a single reference. The cache for conditional expressions checks all three arguments. Hash collisions can affect time and memory.

For a choice between functions, split on the earliest tested input among the condition and both alternatives, recursively evaluate the two restrictions and join them at that input. The recursion terminates by strict ordering. Induction on remaining input bits proves exactness of this operation. Each Boolean gate and all conditional merges reduce to these choices. Substitution replaces the test of bit $j$ with a choice using the function for the next value of that bit. Recursion on the input graph implements simultaneous composition. Caching each original node is valid because the substitution vector is fixed for that doubling.

## One return

The v3.8 control graph partitions instruction addresses by mutual reachability. The planner follows reset to the first repeated PC and uses the first entry into that PC's component as its one header. This chooses where to try compilation. Correctness for arbitrary starting states comes from checks at the actual entry. Any specialized register values are tested on entry and checked for preservation on return. Noncanonical flag bytes force single stepping. The header remains constant across an accepted return.

At tick zero the initial symbolic state names the incoming bits, with guarded constants substituted. Each lane at tick $i$ consists of a PC, a predicate selecting incoming words and 84 functions giving the data state on that predicate. The base lane includes every guarded word. Apply the existing v3.8 instruction gates, split conditional branches by the actual tested flag, and form the two possible successor PCs with eight-bit wrapping. A watch uses the just executed byte and the new PC and data. OR every path-restricted match into an accumulated hit function.

For any given input the next instruction and successor are unique. Therefore the predicates reaching a particular PC at a particular tick are disjoint. Merging functions with a conditional choice on each incoming path preserves all defined values. Values outside the union are immaterial. A path reaching the header leaves the frontier and contributes its state and positive tick count to the return functions. Induction on ticks proves the construction. Distinct first-return times also have disjoint inputs.

The frontier is bounded to 256 clocks and 4,096 processed PC and tick pairs. Any unfinished input is vetoed. If the builder exhausts nodes or conditional operations, the incomplete level is discarded. The initial level accepts exactly its represented returns that have no watch hit and preserve the guard. A nonreturning path, a return with an event, or an exhausted plan can always proceed one instruction at a time.

## Composition

Write $S=(T,c,v)$ for a candidate block. A zero veto $v(x)$ guarantees a positive representable cost $c(x)$, exact state $T(x)$ at that return, preserved header assumptions and an empty event set at every intervening boundary including the last one. For vetoed inputs the state and price functions carry no guarantee. For two consecutive blocks the combined state, price and veto are

$$
T_{12}(x)=T_2(T_1(x)),\qquad
c_{12}(x)=c_1(x)+c_2(T_1(x)),
$$

$$
v_{12}(x)=v_1(x)\lor v_2(T_1(x))\lor [c_{12}(x)>2^{64}-1].
$$

The implementation adds the 64 Boolean price bits with a ripple carry. The last carry asserts the overflow veto. For any accepted input both constituent blocks must be accepted at the states at which they will execute. Their positive prices add exactly and their silent intervals concatenate. The first veto masks all arbitrary second-half values arising from an invalid first half. By induction level $k$ covers $2^k$ consecutive returns. This works for variable prices, nonlinear data and multiple orbits. Runtime depends on the diagram sizes.

The default builder permits 262,144 nodes including terminals at any instant, with a configurable ceiling of 4,194,304. Its conditional-operation budget is 128 times the requested node count. A failed doubling leaves previously completed levels usable. During garbage collection every retained root is marked and child references are visited in descending node order. Children were allocated earlier than their parents. Rewriting in ascending order maps each child before its parent and can only decrease its address. The unique and choice tables are rebuilt or cleared after compaction. The published graph contains the retained roots and their transitive children. Identity bits are copied and constant price bits are cached. The separate structural test verifies these decisions.

## Query and proof of minimality

Given remaining deadline $d$, reject a level if even its return count exceeds $d$, its veto is true, or its price exceeds $d$. The selector can reuse the largest published power, descend to smaller levels and step through individual instructions. It needs no monotonicity assumption on watch values. A jump certifies an entire quiet interval. If the selector declines a legal jump the scalar step or smaller power is still valid.

Maintain the invariant that every already committed instruction boundary is quiet and the current state equals the scalar state at the charged clock. Each accepted summary preserves this invariant by composition. After a scalar step, compute the full mask from the actual instruction and post-state. A nonzero mask witnesses the earliest possible hit by the invariant. A zero mask extends the quiet prefix by one. All steps and jumps make positive progress paid from the remaining deadline. This proves termination and the exact deadline answer. The bounded variant may also return after a fixed number of accepted jumps plus scalar steps. In that case the invariant covers its returned prefix and permits exact resumption.

The worst case still requires ordinary stepping across the whole deadline. A small maximum power may also cost more per guest clock than a direct loop. Discovery of a large silent interval and the ability to represent its state transition compactly are separate conditions. The [group argument](Group.md) extends this result to private processors sharing a common clock. See [distant analytical checks](Distant.md), [mixed-radix checks](Mixed.md) and [blind tests](blind/README.md) for evidence and limits. This is a mathematical argument for the algorithm with implementation tests. No formal proof assistant checked the C compiler or runtime.
