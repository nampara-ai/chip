# Synchronous controllers

[Group API](group.h) · [Scheduler](group.c) · [Demonstration and checks](test_group.c)

The host can connect several programs by declaring every externally visible operation as a watch. Each controller has private registers and RAM. All controllers share one guest clock. They can share a read-only event plan or run different programs. The host processes messages after all controllers reach the earliest observable boundary.

## Run the demonstration

From `Hyper-ID4/experiments/events` on Linux with GCC, run

```sh
mkdir -p ../../build
gcc -std=c17 -O3 -Wall -Wextra -Wpedantic -Werror test_group.c group.c events.c -o ../../build/event_group
../../build/event_group --demo
../../build/event_group
```

Three ten-byte controllers move inventory around a ring from A to B to C to A. RAM digit zero holds inventory. Digit one sets a local countdown. Each controller loads the countdown, decrements it to zero, samples inventory and posts a transfer request by storing to digit fifteen if stock was available. One watch reports each such store. A second qualifies the stored value of one. The host transfers one unit per sender, applying all changes together. Countdowns and inventory samples already in registers stay there through any host changes to RAM.

At clock eleven A and B both send, leaving inventories of three, four and one. At clock thirty-one the host processes another pair of transfers, delivers two additional units to A and shortens C's countdown. At clock fifty-nine it changes B's countdown. The controllers make twenty-five transfers by clock one hundred. A and B each hold five units and C has zero. The test checks total stock and the representable range at every boundary.

## Calling the scheduler

Populate each `Id4Actor` with a live plan and a valid initial state. Give `id4_group_until` the writable actor array, its positive length, a clock budget, a positive maximum speculative window and a separate output `Id4Group`. Keep plans alive through the call. Invalid arguments and scratch allocation failure return false before any updates. A zero budget succeeds, preserves state and clears results. The scratch allocation uses one `Id4Run` per actor on positive budgets.

Each successful call covers times from the next instruction through the budget, inclusive. `elapsed` measures shared clocks and `hit_actors` counts actors with any matching watch. Each actor returns its complete state and every watch bit matching at that time. The host inspects all hit masks together, applies a deterministic simultaneous update, then calls the scheduler again with the resulting states. Cap the budget at the next scheduled input. The demonstration processes controller outputs before external deliveries on a tie. Select the ordering appropriate for the application.

The independence assumption is essential. The plan must describe every operation whose intermediate value another controller or the outside world can observe. Shared mutable memory, asynchronous input during a window and side effects in a speculative query violate the contract. This scheduler executes queries sequentially on the host. Simultaneity refers to the modeled guest clock.

## Earliest time and bounded replay

At the start of a window each actor has a private first event time, taken as infinity if no event occurs. Initialize the span to the smaller of the remaining budget and the window cap. Each pure query replaces the span with the smaller of its input span and that actor's first event time. Induction over the actors gives the exact minimum. The minimum is invariant under actor permutation.

An earlier trial may have advanced farther than the final minimum. Recompute each such trial from its window entry state to the final span. A trial that ended exactly at that span already contains every tie by the inclusive watch contract. Publish the resulting states together. A window with zero matches completes its full span, so the next window starts from a synchronous state with all earlier clocks cleared. This proves earliest detection for the entire call.

Only the final window can require a replay. At most one trial per actor is discarded. Its span is at most the configured cap. The last actor always reaches the minimum directly. With $n$ actors and cap $W$, the discarded charge is bounded by $(n-1)W$ guest instruction boundaries. The computation uses the remaining budget by subtraction so a limit of `UINT64_MAX` is valid. This bound addresses guest clocks. Host cost depends on the event plan and its available summaries.

## Reading the work ledger

Per actor, `certified + scalar` equals the group elapsed time. `discarded_certified + discarded_scalar` charges the entire superseded query, including the part that must be repeated. `overrun` counts just the excess beyond the final span. Subtracting overrun from discarded charge gives the repeated prefix. Use wide arithmetic when summing across actors or combining discarded and committed counters. Each individual field fits in an unsigned 64-bit integer. The sum can exceed that range. The group returns `windows` to expose the scheduling overhead.

In a run through clock 10,003, all three tested caps produced 1,886 transfers with 30,009 committed actor clocks. A one-clock cap used 10,003 windows and zero replays. Both the nineteen-clock and maximum unsigned caps used 1,820 windows and 1,812 replays. Discarded charges were 32,261 and 5,738,486 actor clocks respectively. These are work counts for one schedule. The demonstration also performs a scalar cross-check on every call, so its wall time includes reference work.

## Independent checks

The test advances all actors in lockstep through `id4_step`, evaluating the specific event conditions directly after every instruction. It shares the instruction semantics with the scalar fallback. It checks every field, all ties, the exact stopping time, window count, the per-actor accounting identities and expected trial overruns. The tests include PC wrap, a silent actor, several orderings, zero clocks, invalid arguments, budget and window endpoint ties, and resumption after host changes. The 7,453 scalar-checked calls include 2,091 simultaneous boundaries and 5,113 replayed trials.

Four additional analytical calls use two twelve-digit counters and one silent actor running through 256 no-operation instructions. Each counter first writes its highest digit on increment $H=16^{11}$. Two setup instructions precede the loop. Each visit to a lower digit before that increment costs five instructions including its share of the return path. The final increment passes through eleven lower digits at four instructions each and reaches the high store after three further instructions. The first event is at

$$
T = 2 + 5 \sum_{j=0}^{10}\left\lfloor\frac{H-1}{16^j}\right\rfloor + 4\cdot11 + 3 = 93{,}824{,}992{,}236{,}874.
$$

The test checks budgets one clock before, exactly at, one clock after and at the unsigned maximum. The last case deliberately discards a silent trial of the full unsigned maximum length. The silent actor must end with PC advanced by the shared elapsed time modulo 256. Both counters must preserve their independent high RAM contents, and the pre-store budget must expose the updated accumulator before the RAM write. The long checks require sufficient compiled levels and positive certified work.

Seven local fault injections were compiled separately. Replaying from a speculative endpoint failed state equality. Suppressing later ties and suppressing events exactly on the budget each failed the group result check. Retaining stale hits on a zero budget failed mask equality. Omitting the discarded scalar charge, ignoring the window cap and counting an entire discarded query as overrun failed their respective ledger checks.
