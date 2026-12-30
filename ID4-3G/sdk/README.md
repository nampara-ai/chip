# ID4-3G · SDK field guide

**[112 components](Parts.md) · [Machine index](catalog.json) · [Circuit](../circuits/id4.h) · [Offline instrument](../Virtual-Chip-7.html)**

ID4-3G is a programmable four-bit processor built from a network of ideal MOSFETs. The program supplies voltages at the instruction pins. The circuit determines its next address, register values, flags and memory contents.

| To find | Start here | Follow through |
|---|---|---|
| A part or builder | [Parts](Parts.md) | Signature, electrical contract, implementation and fixture |
| A particular transistor | [Device lookup](#device-lookup) | Macro invocation, terminal names, model and functional unit |
| A voltage or current | [Electrical model](#electrical-model) | [Exact reference](../ledger/physics.py), [C evaluator](../device/ideal.h), [assembly](../src/nodal.h) |
| A bad instruction | [Clock and state](#clock-and-state) | [Bus](../cpu_bus.h), [capture](../cpu_mna.c), [independent instruction reference](../verify/id4.py) |
| A change to the design | [Release practice](#release-practice) | Regeneration, independent checks and recovery |

## First run

Start in `ID4-3G/`. For an offline run, open the bundled HTML file in a browser with WebAssembly. The source build uses C17, the system math library, Make and CPython 3.11 or newer. The following shell commands use a Unix shell.

```sh
make id4
printf '\227\244\021' | build/cpu_mna --rom - --cycles 3 --csv run.csv
```

The three bytes are `97 A4 11`. They load 7 into R0, copy R0 into R1, then add R1 to R0. The final R0 is E in hexadecimal. R1 remains 7. The packed register word is 126 in decimal. N and V are set because the signed sum exceeds +7. The CSV contains 3,356 samples including the reset prefix. Per-cycle records and a summary go to standard error.

### Build a part

```python
from ledger import Circuit, kit, check

c = Circuit('example')
x = c.input('x')
c.output('y', kit['inverter'](c, x), load=2)
for level in (0, 1, 0):
    c.test({'x': level}, {'y': 1-level})
for matched in (True, False):
    print(check(c, matched))
```

Declare every input before adding samples. A scalar input returns a node name. An explicit width returns a list, with the least significant bit first. Output loads use femtofarads. Unspecified inputs retain their last target. Use `analog` for voltages and a pair of inclusive bounds for an expected scalar. Sample durations are positive multiples of 1/3 ps. An ordinary digital expectation accepts low at or below 0.2 V and high at or above 0.8 V.

```sh
python3 -B -m tools.atlas inverter
python3 -B -m ledger check inverter --nominal
python3 -B -m ledger model inverter > model.json
python3 -B -m ledger emit inverter > example.c
cc -std=c17 -O3 -ffp-contract=off example.c -lm -o example
python3 -B -m ledger vectors inverter | ./example --trace > example.csv
```

A component name resolves to its complete test fixture. Several components can share one fixture. `model` describes the exact equations. `emit` writes self-contained C. `vectors` emits each duration in ticks followed by input targets in declaration order. Use `python3 -B -m ledger emit id4` to export the full ROM-driven processor. The catalog's `id4_execute` fixture tests the combinational transition separately.

## Device lookup

```sh
python3 -B -m tools.atlas M1028
python3 -B -m tools.atlas --net RAM0_0
python3 -B -m tools.atlas --devices > devices.jsonl
```

Each device ID is the zero-based position in the expanded netlist, with at least four digits. M1028 is the NMOS pull-down at RAM0_0. Its gate is n487 and its source and bulk connect to VSS. Find the listed `line` in [id4.h](../circuits/id4.h), then the `definition` and zero-based `offset` in that macro. A literal record points directly to its own line. Line numbers start at 1. Use the source hashes in [catalog.json](catalog.json) to identify the exact revision. Device ordinals and macro names are local to that topology.

Each `path` is a call chain of function names and one-based source lines inside [tools/id4.py](../tools/id4.py). Follow M1028 from `build` to `memory` to the pull-down in `inv`. Run `--net RAM0_0` to see all seven devices touching that node. Use `--net n487` to follow the feedback path through the other inverter. Bulk labels describe the rail convention. The C solver can supply zero at the isolated body for either polarity because current, charge and the derivatives are independent of its potential.

An atlas `record` is `[m,d,g,s]`. The first index selects the geometry table. The others index the drain, gate and source in `labels`. Polarity selects the isolated body connection. Nodes 0 through NN−1 are unknowns. The remaining nodes are prescribed boundary voltages. The full processor has 1,003 unknowns and 13 driven nodes, including two rails, CLK, CLKB, RESET and eight instruction pins.

### Two meanings for the same ten bits

A source wired to a supply needs one bit to identify its rail. The compiler uses the remaining nine bits in that field for its geometry. This works because the builder exposes every source connection before compilation.

Read each processor initializer as `[t,d,g,u]`. The tag t uses two bits. The other fields use ten bits each. Drain d and gate g always have their original node numbers. The constant B is `V7_BANK` and G is `GND`, the number of unknown nodes.

| Tag | Geometry m | Source s | Count on ID4-3G |
|---|---|---|---|
| 0, 1, 2 | B + t | u | 2,411 |
| 3 | floor(u/2) | G + (u mod 2) | 215 |

**Derivation.** Find the set of model indices whose sources ever leave the two rails. Set B to the smallest, or zero for the empty set. On this processor the set is {4, 5, 6}. Use the first three tags whenever $B\le m<B+3$, including rail connections in those models. All remaining sources satisfy $s=G+b$ with $b\in\{0,1\}$. Encode $u=2m+b$. Integer quotient and remainder recover each operand uniquely. For at most 512 models, $u\le1023$. For at most 1,024 nodes, every direct index also fits. [The compiler](../tools/id4.py) requires all three bounds, including the span of the free models, and a symbolic layout. The fallback keeps four explicit indices.

**Example.** M1028 uses [0, 718, 373, 1003], which selects geometry 4 and source VSS. M0001 uses [3, 973, 1007, 3]. The payload 3 recovers geometry 1 and source 1004, or VDD. Device IDs, stamp order and voltages survive the round trip.

[The solver](../src/nodal.h) decodes the source for the sparsity graph and retains it in `Link.s` at setup. It reads the geometry on a stamp cache miss. Each of the 2,626 records uses four bytes on the tested native and WebAssembly targets. Together they occupy 10,504 bytes. C bit-field layout depends on the compiler. Exchanging data uses the existing wire formats. [The compiled probe](../ledger/probe.c) and [the independent check](../ledger/physics_test.py) compare polarity, width, length and three terminal indices against the circuit builder for every device.

### How the compressed circuit expands

1. [Net.build](../tools/id4.py) emits devices in their physical connection order. The compiler keeps this order through every subsequent step.
2. The compiler examines windows of 28, 24, 16, 12, 8, 6, 4 and 2 devices. It holds the first field fixed and names each distinct number in the other three fields by first appearance. Matching windows have the same sequence of first fields and the same pattern of equal numbers. A tag 3 payload participates as a number during this step. Its position and tag give it meaning after expansion.
3. For a shape with at least six nonoverlapping occurrences, a macro stores the pattern once. Any parameter with the same value in every instance becomes a literal. Each invocation supplies the remaining values in first-use order. Parameter names run from a to z and continue with x0, x1 and so on. A window can cross functional units. Its meaning comes from its expanded records.
4. The C preprocessor restores the original ordered array. Each occurrence has its own device stamp. Connected terminals share a node voltage. Each node retains the sum of its terminal and capacitor charges at the last accepted step. [The indexer](../tools/atlas.py) independently substitutes each macro argument, decodes the tag and compares every resulting record with the circuit builder.
5. Public `ledger.emit(c)` retains the legacy layout for existing header consumers. `ledger.source(c)` emits an entire translation unit. The compact form derives the sparse matrix locations at setup. Binary initial values can occupy bytes. Nonbinary initial conditions retain double precision.

### Recovering the sparse matrix from the transistors

The generated processor header carries 2,626 transistor records. Each record names three electrical nodes. Connecting all three pairs of unknowns produces the initial sparsity graph. A pair indicates a possible derivative in either direction. The two numerical derivatives can differ.

[The compiler](../tools/id4.py) chooses the elimination order before numbering the nodes. [The native solver](../src/nodal.h) then reconstructs the filled pattern directly from these numbers. `V7_SYMBOLIC` selects this path for compact CPU layouts with at most 32,767 nodes, slots and models and no passive branches. Layouts outside those bounds retain explicit arrays.

1. In `join`, direct each edge from the smaller index to the larger. Ignore self-pairs and fixed voltages. Keep each row sorted and unique. During construction, zero is the empty link and cell numbers start at one. The zeroed sentinel has destination zero. Every real destination exceeds its nonnegative row index, so the equality check also works at the sentinel.
2. In `symbolic`, visit rows in increasing order. Copy each row to `column`. Its least neighbor is its elimination-tree parent. Forward every neighbor to this parent. The first forwarding is a self-pair and leaves the graph unchanged. The row now has its final start offset.
3. In `V7_INDEX(a)`, `head` and `col` name the resulting arrays. The processor has 1,004 offsets and 5,870 entries. A row with no neighbors has equal consecutive offsets. The edge lists share storage with the upper numerical coefficients, which are cleared before assembly. Every circuit instance owns its own workspace.

**Why forwarding suffices.** Eliminating a vertex makes all its later neighbors a clique. Let the least one be p. Every other neighbor needs a connection to p immediately. Every pair of neighbors larger than p can wait until p is eliminated. Neither endpoint is processed before p. Applying the same argument down the remaining order yields exactly the clique closure. The Python reference explicitly connects the clique and [checks every slot](../ledger/physics_test.py) against the native result.

The compiler packs binary startup values into 64-bit words. Node i uses word floor(i/64), bit i modulo 64, with the lowest index at the least significant bit. Fractional inputs retain a double per value. Short ASCII labels occupy eight bytes each including the terminator. This allows a single indexed address calculation with no per-label pointer relocation. The fallback uses a pointer table for longer names.

## Electrical model

### Terminals and units

The rational reference uses SI units. The C evaluator also uses SI units. The solver uses V, ps, mA, fC, fF, mS, mW and fJ. Thus 1 fC/ps is 1 mA and 1 V·fC is 1 fJ. The trace converts current to amperes and charge to coulombs. A positive terminal current enters the device. C and Python terminal tuples use gate, drain, source, body. Net records use the order given above.

| Geometry at unit drive | NMOS width | PMOS width | NMOS mobility | PMOS mobility |
|---|---:|---:|---:|---:|
| Matched | 750 nm | 750 nm | 0.030 | 0.030 |
| Nominal | 500 nm | 1,000 nm | 0.045 | 0.0225 |

Mobility is in m²/(V·s). The reference length is 100 nm, oxide thickness 2 nm, relative permittivity 3.9 and threshold magnitude 0.35 V. Width scales with drive. Each internal source or drain attachment adds 0.1 fF times its width scale to ground by default. A shared diffusion node accumulates all its attachments. Explicit capacitors can also couple two moving nodes.

### One equation for both directions

Let $p=+1$ for NMOS and $p=-1$ for PMOS. Let $C_{ox}=\epsilon_0\epsilon_r/t_{ox}$, $C_g=C_{ox}WL$ and $k=\mu C_{ox}W/L$. Define the clipped source and drain overdrives

$$u=\max(0,p(V_G-V_S)-V_T),\quad v=\max(0,p(V_G-V_D)-V_T).$$

The nominal drain current is $I_D=pk(u^2-v^2)/2$. Source current is its opposite. Gate and bulk DC currents vanish. Channel heat is $I_D(V_D-V_S)$. Swapping source and drain exchanges the two overdrives. Both zero means cutoff, one positive means saturation, and both positive means triode. The C implementation uses a region-specific factorization to control rounding.

For $u+v>0$, define $P(a,b)=2a^3+4a^2b+6ab^2+3b^3$. The Ward-Dutton partition is

$$Q_D=-\frac{2p C_g P(u,v)}{15(u+v)^2},\quad Q_S=-\frac{2p C_g P(v,u)}{15(u+v)^2},\quad Q_G=-(Q_D+Q_S),\quad Q_B=0.$$

The exact evaluator uses the common factor $2 C_g/[15(u+v)^3]$ in the charge derivatives. Multiplying by $u+v$ gives the partition coefficient. It computes $Q_G$ independently as $2p C_g(u^2+uv+v^2)/[3(u+v)]$ so that the charge sum also checks the partition. It detects source reversal by comparing the two **unclipped** overdrives. Their difference is $p(V_D-V_S)$.

For the active channel let $m=\max(u,v)$, $\eta=\min(u,v)/m$ and $a=m(1-\eta)$. In `channel_by_drop`, an input fraction $f$ of the channel voltage drop corresponds to local overdrive $w=m-fa$ and position $y/L=f(m+w)/(2m-a)$. At saturation this parametrizes the conducting segment up to pinch-off. The ideal field and carrier speed are singular at $w=0$ and the exact model returns `None` for both.

At cutoff all channel charges vanish. At the exact onset of inversion the charge derivative can be undefined. The rational model reports that boundary explicitly. The transient solver uses the cutoff tangent there. The isolated body has zero body effect. This model omits leakage, velocity saturation, process variation and distributed interconnect parasitics. Internal nodes can overshoot the rails during charge redistribution. The solver preserves those excursions.

**Finite-value checks.** With IEEE 754 arithmetic and fast math disabled, a finite sum or difference implies two finite operands. [The evaluator](../device/ideal.h) checks $Q_G=-(Q_D+Q_S)$ and the derivative containing both $g_m$ and $g_{ds}$. For each voltage column it checks the gate derivative formed from the two diffusion derivatives. This covers all computed terminal entries because the body terms are constant zero. Heat has its own check.

### From charge to a clocked circuit

For each unconstrained node $i$, backward Euler solves

$$r_i=\sum I_{i,DC}(V)+h[Q_i(V)-Q_i^{old}]=0,\qquad h=1/\Delta t.$$

DC initialization uses $h=0$. The processor solves the DC operating point. A generic fixture assembles its declared initial voltages once to seed charge history. A changed fixture target ramps from the present voltage to the new target over 25 ticks. A locked clock overrides that input ramp. A resistor contributes $G(V_i-V_j)$ and a capacitor contributes $C(V_i-V_j)$ to current and charge respectively, with an opposite contribution at the other terminal. The local Jacobian in drain, gate, source order uses $s=(1,0,-1)$ and

$$J_{ij}=s_i\,10^3\,\frac{\partial I_D}{\partial V_j}+h\,10^{15}\,\frac{\partial Q_i}{\partial V_j}.$$

Here the derivatives use SI values and the numerical value of $h$ uses inverse picoseconds. The DC and charge terms are recomputed when their arguments change. A zero channel stamp still leaves the previous accepted charge in the node equation. The previous charge changes only after convergence.

### Reusing electrical state

Think of a node shared by twenty gates. A voltage change at that node can affect all twenty devices. [The solver](../src/nodal.h) records the previous voltage once in `last`. On each rebuild, `changed[i]` tests whether $V_i$ or $h$ changed by C floating-point comparison. A transistor needs evaluation if any of its three active terminals changed. This keeps the original equality rule, including equality of the two signs of zero. Setup and failed device evaluations set `slope` to NaN to force a complete evaluation.

For fixed topology, geometry and loads, the DC vector, charge vector, heat and Jacobian depend on $(V,h)$. `fresh` allows reuse of the assembled values when the entire voltage vector and $h$ match byte for byte. Requiring identical bytes also detects changes in the sign of zero. Every call computes $r_i=I_{i,DC}+h(Q_i-Q_i^{old})$ again, including the KCL and charge checks. For example, accepting a step replaces $Q_i^{old}$ with $Q_i$. The next displacement term at the same voltage becomes zero.

The three scratch arrays share storage in time order. Device evaluation finishes reading `changed` before accumulation writes `dc`. Elimination clears `fresh` before overwriting the matrix and writing the Newton correction `dx`. A retry after elimination must assemble again. [The test](../tests/nodal.c) varies charge history, forces an evaluation failure, changes the timestep and perturbs each node in both geometries. It compares the result with a fresh assembly.

[Ordering](../tools/order.py) minimizes the product of current row and column degrees with degree sum and label as tie breakers. Eliminating a node connects its remaining neighbors. `head[i]:head[i+1]` identifies the sorted column indices for row i above the diagonal. Opposing matrix entries share a position in separate upper and lower arrays. Tied terminals accumulate on the diagonal. Driven pins contribute to the residual through known voltages.

### Finding Schur destinations once

For pivot $i$ and neighbor $j$, compute $v=L_{ji}(1/D_i)$ and $w=U_{ij}(1/D_i)$. The pivot guard advances when both scaled factors are zero. Otherwise each subsequent neighbor $k$ of $i$ must occur in row $j$ by clique closure. Subtract $vU_{ik}$ from $U_{jk}$ and $wL_{ki}$ from $L_{kj}$ in increasing order of $k$.

Each source slot has a fixed list of destinations. Let $S$ contain the columns after $j$ in row $i$. Let $t_j(k)$ give the zero-based position of column $k$ within row $j$. Encode the list as

$$M(i,j)=\sum_{k\in S} 2^{t_j(k)}.$$

Strict ordering makes the positions distinct. The lowest set bit selects the next destination. Clearing it advances to the next column in the original order. The empty suffix gives mask zero. As a small example, take row $i$ with columns $(3,6,9)$ and row 3 with columns $(4,6,7,9)$. For $j=3$ the mask is $2^1+2^3=10$. The two updates land at positions 1 and 3.

[The generator](../tools/id4.py) counts distinct masks. [Setup](../src/nodal.h) reconstructs them from the graph and checks the count. Group masks by their number of set bits $b=|S|$. The solver already knows $b$ from the end of the source row. For slot `p`, `mask[first[b]+path[p]]` uses a one-byte index within that group. ID4-3G has 5,870 slots, 980 masks and at most 88 masks per group. The three arrays use $5870+4(980)+2(32)=9854$ bytes before alignment.

`V7_PATHS` requires a nonempty symbolic pattern, at most 32 entries per row and at most 256 masks per group. `V7_WALK` enables the bit scan on GCC and Clang. Other builds merge the two sorted rows directly, advancing the destination cursor until its column matches each source column. Exhausting that row early signals a malformed pattern. [The regression](../tests/nodal.c) expands every selected mask against the source and destination columns.

Even a zero multiplicand can change a sign bit. Under round-to-nearest, $(-0)-(-0)=+0$. [The regression](../tests/nodal.c) seeds both destination coefficients with negative zero and applies a negative factor to a positive zero. It checks both signs after elimination. The test translation unit enables assertions even when the compiler predefines NDEBUG. Reverse substitution accumulates the maximum absolute correction for Newton damping. The build disables floating-point contraction.

The Newton solve uses at most 24 assemblies per tick. It rejects a nonfinite or tiny pivot below $10^{-18}$ mS in magnitude and limits the largest voltage correction to 0.3 V. Acceptance requires a maximum internal residual of $5\times10^{-13}$ A. The energy balance per accepted step is the work supplied by VDD and input pins, less dissipated heat and $\sum_i V_i\Delta Q_i$. The charge-work term uses the endpoint voltage. It differs from the change in stored capacitor energy for a finite time step.

## Reading the compact forms

| Name | How to expand it |
|---|---|
| [`_pins`, `_bench`](../blocks/core.py) | Read a pin list left to right. A bare name is a scalar and `a:4` creates four pins unless a common width is supplied. The fixture calls the builder with these inputs and binds output groups in declaration order. |
| [`_fields`, `_vectors`, `_rise`](../blocks/core.py) | Tuples bind in declared port or pad order with a strict width check. Dictionaries update selected names. A rising-edge pair binds its clock separately and can check both observations. |
| [`sram_case`](../ledger/memory.py) | The access helper reads when v is None. Every integer including zero requests a write. Each test step observes the full 64-bit storage word. |
| [`_tree`](../blocks/arithmetic.py) | Combine adjacent pairs per level. An unmatched last member advances unchanged. This preserves gate order and the depth of every path. |
| [`_chain`](../blocks/arithmetic.py) | At stage i use propagate P, generate G and incoming carry C. A half adder computes P XOR C and P AND C. The next carry is G OR (P AND C). An incrementer has G = 0 and starts with C = 1. |
| [`_capture`](../blocks/control.py) | Each D input receives active AND mux(select, step, data). The step input can hold the old bit or advance a counter. Reset suppresses the D input through active. |
| [`Bias`](../src/nodal.h) | One stamp per device. The key is the exact tuple (drain voltage, gate voltage, source voltage, inverse timestep). Geometry is fixed for its lifetime. All stamps share the node voltages in `last` and the inverse timestep in `slope`. Setup and failed device evaluation invalidate that key. The payload holds current, three charges, heat and the nine Jacobian entries. |
| [`Link`](../src/nodal.h) | Indices dg, ds and gs identify pairs of off-diagonal entries. Each uses 16 signed bits through 32,767 slots and 32 bits above that threshold. The cached source uses 15 bits for up to 32,768 nodes and 31 bits above that threshold. The off bit suppresses the current stamp at cutoff. Stored charge from the preceding step still enters the residual. Independent stamps can run in parallel. The reduction follows device order. |
| [`sense`, `capture`](../cpu_mna.c) | Scan each little-endian bus from the highest bit down. At each pin double the accumulated unsigned word and add one if its voltage exceeds 0.5 V. Every prefix fits in 64 bits. The running minimum of the absolute distances to 0.5 V covers all four buses in any visitation order. |
| [`ite`](../verify/boolean.py) | A binary decision diagram selects between two functions. Equal branches collapse. Each variable and ordered branch pair has one node. Caching the triple of condition and two choices reuses the decision. |

### Proving several signals in one search

[The switch solver](../blocks/ideal.py) represents a conducting transistor as equality between its terminals. Each clause permits either an open transistor or one direction of the equality. A satisfying partial assignment must already contain a true literal for every clause. Any omitted bit is free in that assignment.

Collect the signed queried literals from one such assignment in a candidate set S. Search the same circuit with the same known pins and one additional clause, $\bigvee_{x\in S}\neg x$. A new witness contradicts at least one candidate. Intersect S with its true literals and repeat. A literal omitted by the new witness can also be dropped because the assignment already satisfies every clause. When the added clause is unsatisfiable, the circuit forces every surviving literal. Each successful search removes at least one candidate. An empty S ends the loop. Unsatisfiable initial conditions still raise `Inconsistent`.

[Boolean decision diagrams](../verify/boolean.py) provide a separate check. `branch` splits all three arguments at the earliest decision variable. An argument independent of that variable enters both branches unchanged. `when` applies this selection to corresponding bits of two equal-width words. [Formal fixtures](../ledger/formal.py) drop identical children before constructing a decision node.

[The formal checker](../ledger/formal.py) builds a reference truth table for each declared set of inputs. `_Proof._spec` gives the circuit and the independently written integer function those pins in the same order. In `_pick`, equality of the address to word i is shared by all columns. Output bit k is the OR over i of that equality AND bit k of word i. An address with no matching row yields zero. The processor check obtains ALU reference results by executing each opcode in the architectural oracle.

### Bit planes for exhaustive arithmetic

[`BitParallel`](../blocks/arithmetic.py) gives trial i bit position i in each logic value. For W columns and rows $r_i$, output column k is $\sum_i 2^i ((r_i \mathbin{\mathrm{div}} 2^k)\bmod 2)$. The same transpose unpacks the results.

The implementation concatenates fixed-width binary rows with the most significant digit first. In `matrix[~k::-width]` the start index is $-k-1$, exactly column k of the last row. The negative stride visits that column in reverse row order. Base-two conversion now puts row zero at bit zero. Two transposes with exchanged dimensions recover the original rectangle. Temporary storage scales with the bit count. This operation batches Boolean checks. Each analog step still solves the circuit equations.

### The switch test in 193 bit planes

[The switch verifier](../tests/switch_id4.py) packs one test into 193 bits. In ascending order the fields have widths 8, 1, 28, 64, 28 and 64 for instruction, reset, previous registers including PC and flags, previous RAM, expected registers and expected RAM. Each column becomes an integer containing the same bit from every test. Gates operate on these integers in parallel. The analog solver independently advances time.

A tile pads up to 256 rows of 256 bits with zeroes. Bit (row r, column c) has address $256r+c$. For $s=1,2,4,8,16,32,64,128$, swap the corresponding row and column bits of that address. A pair with the row bit clear and column bit set has separation $255s$. The division in `_swaps` creates the repeating mask for the lower member of every such pair. XOR identifies unequal bits and flips both members when needed. Eight passes send every address to $256c+r$. Discard the unused planes and concatenate tiles in input order.

## Clock and state

The model advances 1,000 integer ticks per 3 GHz period. A tick is 1/3 ps. The 50% crossings occur at ticks 250 and 750 modulo 1,000. A 25-tick linear ramp spans 15 ticks from 20% to 80%, or 5 ps. `phase_at` sets phase zero at the rising midpoint.

| Event | Timing | Observation |
|---|---|---|
| Reset capture | Tick 355 | PC, flags and four registers must read zero. SRAM starts at zero on a cold boot. RESET preserves SRAM. |
| Reset release | Ticks 400 through 425 | RESET ramps from 1 V to 0 V |
| ROM transition | Phase 150 through 175 | The external 256-byte image drives the next instruction |
| Readiness check | Phases 106 through 987 | The solver watches the 28 next-state pins and RAM levels |
| Instruction capture | Tick 355 + 1,000 × n, n ≥ 1 | Captured PC, registers and flags must agree with the prepared state |

The decision boundary is 0.5 V. Capture requires a distance of at least 0.3 V from that boundary. [The refinement test](../tests/refine.c) checks each RAM, PC, register and flag pin directly at every capture. The reported `margin_V` subtracts 0.3 V from the minimum captured distance. The initial `data_ready_ps` corresponds to phase 106. A change on the 28 next-state bits or a margin violation on those bits or in RAM moves the timestamp to the following tick. A RAM transition by itself leaves the timestamp unchanged. This represents modeled timing. Wall-clock throughput depends on the host.

[Locked lanes](../src/locked.h) separately expose 6 GHz and 4.5 GHz strobes, 12 and 9 Gbit/s DDR signals and a 225 Gbit/s NRZ pair. The pair's alternating-pattern Nyquist rate is 112.5 GHz. Fractional edge position comes from integer phase arithmetic. Use temporal subdivision when a transition needs more samples. These are stimulus generators. The CPU reads its ROM through the eight instruction pins.

### Generating the voltage boundaries

For integer tick n, define $d=((n\bmod1000+250)\bmod1000)-500$. The [clock](../src/locked.h) is $\mathrm{clip}((525-2|d|)/50,0,1)$ volts. This folds both halves of the trapezoid onto the same ramp. Reducing n first keeps the integer sum bounded. For a fractional ROM transition u, the four old and new bit pairs 00, 01, 10 and 11 select voltages $0,u,1-u,1$ in [cpu_bus.h](../cpu_bus.h).

[The waveform evaluator](../device/ideal.h) treats 00 as low, 01 as a rising edge, 10 as a falling edge and 11 as high. A clock or an active return-to-zero pulse selects 01 before the fall starts and 10 thereafter, with the fall measured from its own origin. An idle return-to-zero pulse selects 00. The [wire check](../wire_proto.h) sets flag bit 2 before comparison. The allowed results 4, 5 and 6 admit precisely the original flags 0, 1, 2, 4, 5 and 6. Positive multiples of 1,000 fit one more sample in a 64-bit counter since $2^{64}-1$ leaves remainder 615.

[The standalone feeder](../feeder.c) evaluates all legal gate inputs once per configuration. Clock, return-to-zero and non-return-to-zero require 1, 2 and 4 states respectively. At each bit b use $s'=(2s+b)\bmod N$ to index a period. With N = 4 the index retains the preceding and current bit. The other three terminal voltages are fixed by the caller. The feeder emits 1,000 samples per period and one final sample. The transistor still evaluates charge change across consecutive frames. The processor still solves the internal nodes on every tick.

### Instruction card

Bytes have a high opcode nibble and low operand nibble. Register format uses bits 3–2 for destination D and 1–0 for source S. Arithmetic wraps modulo 16. Flags in increasing bit order are zero, carry, negative and signed overflow. Unlisted flags retain their values.

| High nibble | Operation | Flags |
|---|---|---|
| 0 | Advance | None |
| 1, 2 | D gets D + S or D − S | Z C N V. Subtraction sets C when no borrow occurs |
| 3, 4, 5, 6 | AND, OR, XOR with S, complement D | Z N |
| 7, 8 | Logical left or right by one | Z C N. C receives the departing bit |
| 9, A | Load immediate into R0, copy S into D | None |
| B, C | Read RAM into R0, store R0 into RAM | Load updates Z N |
| D, E, F | Branch on Z, on C, or always | None |

Ordinary execution increments the eight-bit PC. Taken branches add the signed low nibble to the current PC modulo 256. F0 loops at the same address while the clock keeps running. A program image contains 1 to 256 bytes. The remaining ROM positions read zero.

## Release practice

Run these commands from the chip directory with Python assertions enabled.

```sh
python3 -B -m tools.id4
make id4-web
make sdk-refresh
make sdk-full
make sdk-fingerprints
make id4-parallel
make id4-browser
make sdk-package
```

The web rebuild requires Zig with a wasm32-wasi target. Set `ZIG` to its executable. OpenMP support is required for the parallel comparison. The offline browser regression uses Python Playwright with Chromium. The prebuilt HTML runs independently of these build tools.

| Check | Scope |
|---|---|
| `make sdk-check` | Catalog source hashes, signatures, coverage, fixtures, wiring and rendered pages |
| `make sdk-math` | Rational identities, terminal gradients, circuit conservation, switch proofs, SDK and memory tests |
| `make sdk-replay` | Native and exported traces in both geometries against the published reconstruction digests |
| `make sdk-fingerprints` | Four processor runs and all 94 fixture runs checked against the frozen binary64 traces |
| `make sdk-circuits` | Each registered fixture in both geometries with settling and energy checks |
| `make id4-test` | Bus integrity, clock, fanout, ISA, switch topology and physical startup |
| `make id4-full` | Complete program suite with independent architectural state comparisons |
| `make id4-refine` | Convergence comparison at 1,000, 2,000, 4,000 and 8,000 intervals per cycle |

Switch proofs concern ideal logic under their stated phase and held-state assumptions. Electrical checks compare sampled solutions within the specified model. The original historical archive has separate identifiers in [compat.py](../ledger/compat.py). The recovery point for this edition is [e666856](https://github.com/nampara-ai/chip/tree/e6668566a3fc714049a1fc97950b13c02ea84b89/ID4-3G). Restore it to a separate directory with `git archive e666856 ID4-3G | tar -x -C /path/to/empty-directory`.

### Reproducing the electrical comparison

`make sdk-fingerprints` is an additional strict replay. The native and exported CPUs run the same eight-instruction probe in both geometries. The next two ROMs divide 14 by 3 and 13 by 2 through repeated subtraction, with the remainder and quotient stored at RAM addresses 14 and 15. The runs cover 254,943,744 binary64 values including startup. [replay.c](../ledger/replay.c) emits node voltages, charges and current residuals followed by heat, KCL, Gauss and five accumulated work and energy fields in declaration order.

For each of the 47 fixtures, [compat.py](../ledger/compat.py) builds an instrumented standalone C program once. Each geometry produces a separate stream. At every tick [driver.c](../ledger/driver.c) emits V, Q and residual vectors in solver order, followed by peak internal residual for that tick, total charge residual, channel and resistor power, external input power, charge work and energy error. Use solver units. The initial charge seed is excluded. The expected length in doubles is `ticks*(3*nodes+6)`. The 94 streams contain 875,783,514 values. The verifier consumes them incrementally.

Each digest covers the little-endian binary64 bytes in order. The `trace_sha256` values and processor fingerprints are frozen references from the reconstructed release line, verified against fde0b6c. The indexer verifies the set of fixture references before regenerating the catalog. A different compiler or math environment may produce a rounding difference. Inspect the failing fixture and geometry before considering any reference change. Keep the original reference for comparison.

### Maintaining the index

[catalog.json](catalog.json) supplies the registry that [ledger/catalog.py](../ledger/catalog.py) loads. Each public key maps to six maintained fields. `family` groups related parts, `builder` selects a qualified callable from a fixed set of scopes, `bench` selects the exercising circuit, `purpose` explains the role, `law` states the rule and `note` records use and limitations. The loader rejects duplicate JSON keys. A new part needs an entry and a fixture that calls its builder.

The V7 contract fingerprint in [tools/atlas.py](../tools/atlas.py) freezes the original 112 ordered names, families, benches, qualified builders and signatures. Each line contains those five values separated by single spaces and ends with LF. The digest uses UTF-8 and SHA-256. Update the fingerprint deliberately when versioning the API.

Run `make sdk-refresh` and review the diff. The indexer derives the links, signatures, counts and fixture inputs from source and from the circuits actually exercised. It preserves the frozen measurements. Read each changed contract against its code. Automation verifies structural agreement. A person still reviews the meaning of the prose.

`parts` gives the callable, Python signature, implementation span relative to the chip root and the `bench` key. `benches` gives port widths, counts and a digest of the exported layout, serialized stimulus and expected observations. `devices` counts transistors by CPU unit. `source_sha256` records the inventoried project inputs including this guide, with the two catalog outputs excluded. The emitted device stream uses one JSON object per line. Keep the JSON, guide and executable sources together when transporting the kit.

The package inventory consists of the keys in `source_sha256` plus the two catalog outputs. [The packager](../tools/sdk.py) checks a frozen SHA-256 digest of the sorted filename list encoded with Python’s default JSON separators and UTF-8 before reading those paths. A failed catalog check prevents package replacement. The package builder stages a new archive and reads every member back before replacing the prior archive. Keep the published commit and SDK ZIP as a paired recovery point.
