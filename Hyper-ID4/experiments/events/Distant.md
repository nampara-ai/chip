# An independent clock for the last possible hit

The RAM64 processor starts at program counter 77, just before a load from its highest digit. RAM holds $2^{62}$, the registers hold hexadecimal `1000` and the flags hold 3. Watch the store to that digit with post-instruction counter 80 and accumulator 8. This is the `ram64` run named `ties` in [distant.py](distant.py).

The first store writes 5 at clock 3. One top digit update takes $16^{15}$ whole counter increments. Between consecutive top stores the first fifteen stages each charge five clocks per visit, including their share of the return jumps. The last stage charges four clocks. Thus the gap is

$$
I=5\sum_{i=1}^{15}16^i+4=\frac{2^{64}-4}{3}.
$$

The next top stores write 6, 7 and 8 in order. The first 8 arrives at $3+3I=2^{64}-1$. One clock earlier, the accumulator already holds 8 and the top RAM digit still holds 7. The store advances the program counter to 80, with RAM equal to $2^{63}$, registers `1008` and flags 12. Sixty-four distinct watches test the same store with every subset of six additional low-digit conditions. All six digits are zero here. This query therefore returns the largest possible elapsed count and the largest possible hit mask together. The neighboring budget ends one instruction earlier with a zero mask.

## Constructing the oracle

The laboratory covers the four published images `ram64`, `counter32`, `borrow64` and `borrow44`. A fifth image duplicates the final RAM64 store and adjusts its return jump by one byte. Watching the second store tests an observable write with unchanged data. The oracle models these particular images. The engine receives the image, watches, starting state and clock budget.

Let $w$ count active nibbles. Use an ascending coordinate $n$ starting at the loop header. Its physical digit word is $n$ modulo $16^w$ for increments and the digitwise complement of that residue for decrements. Spare digits retain a fixed test pattern. For both directions, traversal $n$ visits digit $i$ precisely when $16^i$ divides $n+1$. This follows by propagation through each successive wrapped low digit. The upper digit visits therefore occur at exactly $n=j16^{w-1}-1$ for positive integers $j$.

For an ordinary stage, charge its load, arithmetic, store, conditional branch and one return jump. A decrement also complements the accumulator after its store. These charges include all jumps because when a higher digit runs, the return path uses one jump for each preceding stage. The upper stage has a single unconditional return jump and no conditional branch. Write $a=5$ for increments and $a=6$ for decrements. Let $b=a-1$ for a single final store and $b=a$ for the duplicate variant. Counting the multiples gives the clock at entry $n$.

$$
T(n)=a\sum_{i=0}^{w-2}\left\lfloor\frac{n}{16^i}\right\rfloor+
b\left\lfloor\frac{n}{16^{w-1}}\right\rfloor.
$$

The Python oracle uses arbitrary-precision integers. It inverts $T$ by binary search. To reconstruct a full state it executes the preceding complete traversal and the unfinished prefix with the [independent Python instruction model](../../reference/ID4-3G/verify/id4.py). At the origin the fixture supplies the initial accumulator and flags. Subsequent complete traversals always overwrite the accumulator and all four flags before consulting them for branch decisions. The lower digit load and arithmetic establish this property. The remaining registers stay fixed.

Each watch requires an exact post-instruction program counter inside the upper stage. The only paths into those watched positions run through the upper digit load. The oracle enumerates all sixteen upper visits in one lap, checking each instruction and retaining all tied bits. The lap length is $L=T(16^w)$. The hit schedule repeats because every upper visit overwrites its scratch fields before the watched positions. For an event at absolute time $t$ and a query beginning at $s$, the next positive distance is $1+((t-s-1)\bmod L)$. The minimum over the schedule gives the earliest hit. An empty schedule or a minimum exceeding the budget selects the budget endpoint.

The oracle checks its charges across every carry or borrow depth and sixteen digit inputs, then follows the first 4,096 returns sequentially per image. It also starts the Python reference at each upper traversal with its reconstructed incoming state and checks the first event or quiet return. The four watch sets cover a store, a contradictory flag condition, a race across adjacent instruction boundaries and the 64-way tie. Stops include interiors, immediate resumptions, seeded random offsets and one clock on each side of reachable targets where the unsigned budget allows.

## Replay

Run from the Hyper-ID4 directory with Python 3.12 and GCC.

```sh
cd experiments/events
python3 -B distant.py --oracle-only
python3 -B distant.py > /tmp/id4-distant.jsonl
gcc -std=c17 -O1 -g -Wall -Wextra -Wpedantic -Werror -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -no-pie distant.c events.c -o /tmp/id4-distant-check
ASAN_OPTIONS=detect_leaks=0 python3 -B distant.py --binary /tmp/id4-distant-check > /tmp/id4-distant-check.jsonl
cmp /tmp/id4-distant.jsonl /tmp/id4-distant-check.jsonl
```

Each JSON line describes one image and watch set. The digest covers the ordered absolute origins, inputs and oracle outputs. For witnesses at the unsigned limit the first array contains the starting program counter, registers, flags, RAM and budget. The second array contains the final fields in the same order followed by elapsed clocks and the hit mask. Large integers require a lossless JSON reader.

The [C driver](distant.c) checks for sufficient compiled levels before launching long queries. For the largest expected elapsed count $E$ in a batch the minimum is the smaller of 52 and the bit length of $E$ minus six. This preflight can fail under tight resource limits. A bounded call with a 65,536 action ceiling must finish before the unlimited call. Their states, hit masks and ledgers must agree. A second bounded call uses a varying allowance from zero to 112 actions. The driver resumes the remaining budget or stops on a hit. The oracle checks both the interruption state and the final result. Every production comparison checks all state fields, the first clock, the complete hit mask and the clock ledger. The test requires a certified advance for runs that exceed a trillion clocks. Elapsed host time never determines a pass.

The default study ran 2,637 queries across twenty compiled plans. The varying allowance interrupted 1,313 queries strictly inside their execution windows. A total of 1,450 returned an event and 1,187 exhausted their budgets. Six returned their first event at the maximum unsigned clock, including three with all 64 watch bits set. Of the full sample, 1,553 queries covered more than a trillion guest clocks. The largest scalar count was 95 and the largest accepted block count was 61. The release and sanitizer records agreed byte for byte. These numbers describe the selected carry and borrow programs and their specified initial trajectories.
