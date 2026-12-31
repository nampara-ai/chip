# Portable compiler draw

[Protocol](Protocol.md) · [Independent reference](campaign.py) · [Node runner](run.js) · [Seed](SEED) · [Record](results.json)

From the parent dispatch directory, use Python 3.12 and Node.js 24 with a temporary output file.

```sh
record=$(mktemp)
python3 -B lab/campaign.py "$(cat lab/SEED)" >"$record" && cmp lab/results.json "$record"
```

The Node process receives only network descriptions, initial states, deadlines, mode choices and the targeted group check. The Python process computes the reference externally using one instruction per device per shared clock. Public notices depend on hit masks evaluated before any delivery. The separate receiver accumulates all incoming payloads by target digit, then resolves competing assignments, XORs and additions. Each firing increments the count at that wire's original index, including zero payloads and triggers matching multiple bits. State comparison covers PC, all registers, flags, every RAM digit, time, all surviving masks and the entire vector of wire counts.

Normalized input and answer digests use compact JSON with sorted keys in Python. The hit masks are decimal strings across the process boundary. Each individual clock number and firing count fits exactly in JavaScript. Python uses integers of arbitrary precision for aggregate counts and arithmetic reference products.

The first case family generates 64 networks. Each yields three configurations, with independent publication and wiring changes, and a total of 18 successive input states per network. Each state comes from the prior reference answer plus any scheduled external change. These trajectories are shared by the three execution policies. They include one forced simultaneous deadline event per network. Eight networks force ties including bit 63. Clock latency is measured in guest clocks. No host timing threshold controls acceptance.

## Shifting visibility

Four additional layouts begin with three machines on one-instruction self-loops. Devices zero and one exchange private updates. A third processor can write to the pair at a public event. Two crossings contribute modular zero through multiplication and bias. Both count on every clock without coupling the components. Other potential crossings are impossible because their watches require an immediate load producing an inconsistent register, a store that differs from the low register, or an impossible destination PC. The expected partition has two components.

Changing the low register of a chosen publisher to ten produces an immediate alarm. Clearing it gives a quiet interval exceeding eight thousand clocks. The host alternates between those conditions. Each adaptive plan must actually enter both dense and sparse paths. The choice between them can depend on measured time. Stable records contain work counters from the forced sparse runs. Steps include speculative attempts. A replay count is the number of overshooting components rerun in those executions.

## Distant calls

Each of twelve further networks has three processors whose instructions leave their states unchanged. Their links implement the following updates modulo sixteen, with all right-hand sides read simultaneously.

$$
x'=x+a y+b,\qquad y'=y+d,\qquad z'=z+m[y=u].
$$

An odd increment $d$ visits every nibble every sixteen clocks. The target $u$ is chosen to occur first at zero-based phase $p$, so $u=y_0+pd$ modulo sixteen with $0\leq p<16$. One wire that always fires also matches a second trigger bit at phase $p$. It still fires exactly once. For any deadline $t$, the three wire counts in declaration order are $t,t,C(t)$ where

$$
C(t)=\left\lfloor\frac{t+15-p}{16}\right\rfloor.
$$

Summing the arithmetic progression gives the independent final state modulo sixteen.

$$
x_t=x_0+a\left(t y_0+d\frac{t(t-1)}{2}\right)+bt,\qquad
y_t=y_0+dt,\qquad
z_t=z_0+m C(t).
$$

After 256 clocks the first two values are restored and the third has received exactly sixteen updates. Every other field is constant. Thus a full recurrence occurs within 256 clocks regardless of the random coefficients. The compiler sees only ordinary ROM bytes, predicates, initial states and links. The test checks these formulas against the synchronous CPU for the first 1,024 clocks in every instance. Each first sparse call must report folded work. Larger calls include adjacent deadlines near the 32-bit and 48-bit boundaries. Half the networks deliberately place an exceptional firing exactly on the final clock of a power-of-two request. The terminal count and state must include it.

This targeted family tests weighted recurrence, arbitrary clock cuts and integer accounting at scale. Its short local periods favor the folding algorithm. This work does not estimate host speed or the frequency of useful recurrences in unrelated software.

## First draw

The local compiler and campaign freeze is 185f6aa537f2b40e3ed90e64d42da66b4941b61e. The [record](results.json) contains the first seed and complete input and reference digests. All 3,636 submitted results matched, and all 1,920 deliberately changed results failed comparison. The figure counts each policy tested on the same scenario. The ordinary CPU workload was 674,501 individual instructions including 36,864 for the arithmetic preflight.

| Family | Reference queries | Compiler results | Reference CPU instructions | Reference transfers |
|---|---:|---:|---:|---:|
| Generated networks | 1,152 | 3,456 | 243,770 | 77,220 |
| Changing publishers | 36 | 108 | 393,867 | 525,168 |
| Arithmetic | 72 | 72 | 36,864 at preflight | 25,344 at preflight |

The generated networks reached public events 457 times, including 124 simultaneous device notifications and twenty outcomes with both bit 63 and another bit on one device. In 507 requests there were private transfers and no public notice. The count of 34,464 wrapped instructions includes movement in both directions across byte zero. Receivers encountered 8,062 target-digit updates with conflicting assignments and 1,489 updates including all three write modes.

The changing publisher trials exercised both dense and sparse choices within every adaptive plan. The forced sparse versions used 7,726 individual steps and 387,173 committed folded leaf clocks with twelve component replays. The arithmetic calls used 66,189 individual instructions across the 72 requests and covered 26,005,646,573,522,976 repeated leaf clocks. Each clock count refers to simulated work. These correctness runs supply no timing comparison.

## Supplemental one-step audit

The [instruction test](isa.py) and its [Node driver](isa.js) were developed separately from the frozen randomized draw. From the parent directory run

```sh
result=$(mktemp)
python3 -B lab/isa.py >"$result" && cmp lab/isa.txt "$result"
```

Exercise 256 instruction encodings times 16 incoming flag patterns times 256 nominal operand pairs, for 1,048,576 inputs. An operation using a repeated register index or ignoring an operand can encounter duplicate architectural inputs. Each opcode occupies its own position under a permutation of the byte address space. The independent Python interpreter and the compiled dense plan each return all architectural fields and masks of ten observations. Compare the SHA-256 digest of the binary records for each opcode. Each record packs the post-PC, the register word in little-endian order, flags, sixteen RAM bytes and the two-byte hit mask in little-endian order. The [saved signature](isa.txt) covers the concatenated hexadecimal opcode digests.

Additional checks require impossible destination PCs, inconsistent immediate-register conditions and contradictory stored values to be absent from the respective live masks. Changing source arrays after compilation must preserve the original plan. Compiling a second plan with a changed payload bias and a third with a replaced ROM and observation must yield the respective new results.
