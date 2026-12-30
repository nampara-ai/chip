# ID4-3G component catalog

[Field guide](README.md) · [Machine index](catalog.json)

Pass the circuit as the first argument to each builder. Counts describe the complete test fixture.

Read `!`, `&`, `|`, `^` as NOT, AND, OR and XOR. Use `**` for powers. In `mux(s,a,b)`, s = 1 selects b. Bit zero has the lowest weight. `q'` is the next state. High impedance means the output path is open.

[DEVICES](#devices) · [LOGIC](#logic) · [ROUTING](#routing) · [STORAGE](#storage) · [ALU](#alu) · [DATAPATH](#datapath) · [FLOW](#flow) · [CONTROL](#control) · [MEMORY](#memory) · [INTERCONNECT](#interconnect) · [ID4](#id4)

## DEVICES

### mosfet

Connect one reversible channel to a drain, gate and source. Polarity selects the carrier type.

`kit['mosfet'](c, p, d, g, s, w=1, length=1)`

`u(x)=max(0,p*(Vg-Vx)-Vt), Id=p*k*(u(s)**2-u(d)**2)/2`

Use p=+1 for NMOS or -1 for PMOS and k=mu\*Cox\*W/L. The builder ties the bulk to its rail. Width and length scale the reference geometry. Positive channel current Id enters the named drain.

[Circuit.mos](../ledger/network.py#L40-L45) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check mosfet`

### nmos

Open an electron channel when the gate rises sufficiently above the lower channel terminal.

`kit['nmos'](c, d, g, s, drive=1, length=1)`

`Vov=Vg-min(Vd,Vs)-0.35 V, k=mu_n*Cox*W/L`

Positive overdrive enables conduction. The nominal unit is 500 nm wide and 100 nm long. Increasing drive scales width, current capacity and gate charge.

[Circuit.nmos](../ledger/network.py#L47-L48) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check nmos`

### pmos

Open a hole channel when the gate falls sufficiently below the higher channel terminal.

`kit['pmos'](c, d, g, s, drive=1, length=1)`

`Vov=max(Vd,Vs)-Vg-0.35 V, k=mu_p*Cox*W/L`

The nominal 1000 nm width compensates for half the electron mobility. For a source at VDD and a lower drain, conducting drain current is negative.

[Circuit.pmos](../ledger/network.py#L50-L51) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check pmos`

### cmos

Use one gate signal to drive a complementary pair with independently sized pull-up and pull-down paths.

`kit['cmos'](c, gate, out=None, wn=1, wp=1)`

`Id_n + Id_p + dQout/dt + Iload_out = 0`

Both drains share out. At settled logic levels the pair inverts. The wn and wp scale factors change drive and loading. During the edge both devices can conduct.

[cmos_pair](../ledger/memory.py#L55-L56) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check cmos`

### nmos_pass

Join two signal nodes through a high-enabled NMOS access device.

`kit['nmos_pass'](c, source, gate, out=None, drive=1)`

`Vhigh_limit = Vgate - Vt`

A 1 V gate charges an initially low, lightly loaded node toward 0.65 V through the channel. The gate also couples charge into the node. Preserve that analog voltage for the next stage.

[nmos_pass](../ledger/memory.py#L43-L44) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check nmos_pass`

### pmos_pass

Join two signal nodes through a low-enabled PMOS access device.

`kit['pmos_pass'](c, source, gate_bar, out=None, drive=1)`

`Vlow_limit = Vgate_bar + Vt`

A 0 V gate discharges an initially high node toward 0.35 V by channel conduction. A high level passes strongly. Actual voltage depends on stored charge and load.

[pmos_pass](../ledger/memory.py#L46-L47) · `pass_and_cmos` · 8 MOSFETs · 2,160 ticks

`python3 -B -m ledger check pmos_pass`

### transmission_gate

Pass either logic level in either direction through parallel complementary channels.

`kit['transmission_gate'](c, source, enable, out=None, enable_bar=None, drive=1)`

`Ipath = In + Ip, enable_bar = !enable`

Supply an inverse enable or let the builder generate it. Disabling both paths can leave charge on an isolated node. Competing drivers can produce real contention.

[transmission_gate](../ledger/memory.py#L58-L60) · `transmission_gate` · 12 MOSFETs · 6,480 ticks

`python3 -B -m ledger check transmission_gate`

### pull_up

Charge an existing output toward VDD through a PMOS controlled by gate_bar.

`kit['pull_up'](c, out, gate_bar, drive=1)`

`Vov = VDD - Vgate_bar - Vt for Vout <= VDD`

A low gate activates the load. The parameter drive scales the width. Check the opposite pull-down control before enabling this path.

[pull_up](../ledger/memory.py#L49-L50) · `active_loads` · 4 MOSFETs · 5,040 ticks

`python3 -B -m ledger check pull_up`

### pull_down

Discharge an existing output toward VSS through a gate-controlled NMOS.

`kit['pull_down'](c, out, gate, drive=1)`

`Vov = Vgate - VSS - Vt for Vout >= VSS`

A high gate activates the load. With both rail paths off the voltage depends on previous charge, capacitive coupling and the rest of the network.

[pull_down](../ledger/memory.py#L52-L53) · `active_loads` · 4 MOSFETs · 5,040 ticks

`python3 -B -m ledger check pull_down`

### storage_gate

Store charge at the common gates of two devices whose channel ends are tied to their respective rails.

`kit['storage_gate'](c, node, drive=1)`

`Qg(V) = Cn*max(0,V-VSS-Vt) - Cp*max(0,VDD-V-Vt)`

Cn and Cp are the two gate-channel capacitances. The slope changes at VSS+Vt and VDD-Vt. Add every other capacitive contribution at this node when calculating a held voltage.

[storage_gate](../ledger/memory.py#L62-L65) · `gate_charge` · 8 MOSFETs · 20,040 ticks

`python3 -B -m ledger check storage_gate`

### capacitor

Couple two distinct nodes through equal and opposite plate charges.

`kit['capacitor'](c, a, b, fF)`

`C=fF*1e-15 F, Qa=C*(Va-Vb), Qb=-Qa, E=C*(Va-Vb)**2/2`

Pass a positive finite value in femtofarads. Use volts, coulombs and seconds for Iab=(Qa_new-Qa_old)/dt. Both plate potentials may change during the same step.

[Circuit.cap](../blocks/core.py#L103-L104) · `capacitive_coupling` · 0 MOSFETs · 1,800 ticks

`python3 -B -m ledger check capacitor`

### bootstrap

Lift a sampled gate above the supply by stepping a coupled clock after disconnecting the sample switch.

`kit['bootstrap'](c, sample, clock, capacitance=10, load=2)`

`F(Vnew)-F(Vold)=Ccouple*dVclk, F(V)=(Ccouple+Cload+Cshunt)*V+Qg(V)`

Charge through the NMOS first, isolate, then raise clock. The relation assumes the access channel stays off. The default 10 fF coupling and 2 fF load allow a transient above 1 V.

[bootstrap](../ledger/memory.py#L67-L71) · `bootstrap` · 3 MOSFETs · 7,680 ticks

`python3 -B -m ledger check bootstrap`

## LOGIC

### inverter

Restore a logic level with opposite polarity using one complementary pair.

`kit['inverter'](c, a, out=None)`

`y = !a`

The NMOS pulls down for high a and the PMOS pulls up for low a. Use the optional out node to close a feedback loop. Slew follows the actual load.

[Circuit.inv](../blocks/core.py#L107-L110) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check inverter`

### nand

Pull the output low only when every input is high.

`kit['nand'](c, *args, out=None)`

`y = !AND(x[0],...,x[n-1])`

At least one input is required. The builder puts n NMOS devices in series and n PMOS devices in parallel. It multiplies each series width by n.

[Circuit.nand](../blocks/core.py#L129-L130) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check nand`

### nor

Pull the output high only when every input is low.

`kit['nor'](c, *args, out=None)`

`y = !OR(x[0],...,x[n-1])`

Supply at least one input. The n PMOS devices in series each get n times the unit width. Parallel NMOS devices provide the discharge paths.

[Circuit.nor](../blocks/core.py#L131-L132) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check nor`

### and_gate

Assert a positive output when every input is high.

`kit['and_gate'](c, *x)`

`y = AND(x[0],...,x[n-1])`

A NAND drives an inverter. Include the internal NAND output as a separate charge-bearing node when analyzing delay.

[Circuit.and_](../blocks/core.py#L133-L133) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check and_gate`

### or_gate

Assert a positive output when at least one input is high.

`kit['or_gate'](c, *x)`

`y = OR(x[0],...,x[n-1])`

A NOR drives an inverter. The NOR pull-up stack controls recovery when the last high input falls.

[Circuit.or_](../blocks/core.py#L134-L134) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check or_gate`

### xor

Detect a difference between two bits using four NAND gates.

`kit['xor'](c, a, b)`

`t=!(a&b), y=!((!(a&t)) & (!(b&t))) = a^b`

The shared first NAND feeds two paths. Input changes close together can cause a transient even when the final parity stays constant.

[Circuit.xor](../blocks/core.py#L149-L151) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check xor`

### xnor

Detect equality between two bits.

`kit['xnor'](c, a, b)`

`y = !(a^b)`

An inverter follows the XOR network. For whole-word equality, combine the per-bit matches across all positions.

[Circuit.xnor](../blocks/core.py#L152-L152) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check xnor`

### aoi

Combine a two-input product with a third input and invert the result in one CMOS network.

`kit['aoi'](c, a, b, c)`

`y = !((a & b) | c)`

The pull-down has a series pair in parallel with a single device. The pull-up is its dual. The last argument alone can force a low output.

[Circuit.aoi](../blocks/core.py#L143-L144) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check aoi`

### oai

Combine a two-input sum with a third input and invert the result in one CMOS network.

`kit['oai'](c, a, b, c)`

`y = !((a | b) & c)`

The PMOS series pair sits in parallel with the third PMOS. A low final input can force a high output. The NMOS network supplies the complementary path.

[Circuit.oai](../blocks/core.py#L145-L146) · `combinational` · 68 MOSFETs · 8,000 ticks

`python3 -B -m ledger check oai`

### tri_state

Let a buffered signal drive a shared node under an active-high enable.

`kit['tri_state'](c, a, enable, out=None)`

`enabled => y=a, disabled => driver=high impedance`

The buffer feeds a transmission gate. A released line can retain charge or follow another driver. High impedance describes the driver state.

[Circuit.tri](../blocks/core.py#L117-L119) · `tri_state` · 8 MOSFETs · 32,000 ticks

`python3 -B -m ledger check tri_state`

## ROUTING

### mux2

Select one of two individual signal bits.

`kit['mux2'](c, sel, a, b)`

`y = (!sel & a) | (sel & b)`

Selection zero passes a. Selection one passes b. The implementation uses a complemented select and three NAND gates with an actively driven output.

[Circuit.mux](../blocks/core.py#L147-L148) · `mux_demux` · 188 MOSFETs · 16,000 ticks

`python3 -B -m ledger check mux2`

### mux

Pick a single bit from an indexed table of signal nodes.

`kit['mux'](c, inputs, select)`

`y=inputs[j], j=sum(select[i]*2**i)`

Supply exactly 2\*\*len(select) inputs. Each stage chooses between adjacent pairs, starting with select bit zero. An empty selector addresses the sole input.

[multiplexer](../blocks/arithmetic.py#L67-L71) · `mux_demux` · 188 MOSFETs · 16,000 ticks

`python3 -B -m ledger check mux`

### demux

Route one input to the addressed output and drive the remaining outputs low.

`kit['demux'](c, value, select)`

`y[i] = value & (i == address)`

The input acts as the decoder enable. When value is low all output positions read zero for every address.

[demultiplexer](../blocks/arithmetic.py#L81-L82) · `mux_demux` · 188 MOSFETs · 16,000 ticks

`python3 -B -m ledger check demux`

### row_decoder

Select a row from an array of 2\*\*n rows.

`kit['row_decoder'](c, select, enable=None)`

`row[i] = enable & (i == sum(select[k]*2**k))`

The optional enable defaults high. Use word_lines when the selected row also needs a sized physical driver. Change the address with the array disabled to avoid transient row selection.

[decoder](../blocks/arithmetic.py#L73-L79) · `binary_decoders` · 358 MOSFETs · 18,000 ticks

`python3 -B -m ledger check row_decoder`

### column_decoder

Turn a binary column address into individual column selects.

`kit['column_decoder'](c, select, enable=None)`

`column[i] = enable & (address == i)`

Each selector bit doubles the line count. The result contains control nodes. Connect those nodes to the pass devices or multiplexers for the actual column data.

[decoder](../blocks/arithmetic.py#L73-L79) · `binary_decoders` · 358 MOSFETs · 18,000 ticks

`python3 -B -m ledger check column_decoder`

### register_decoder

Produce the write strobes for an indexed register bank.

`kit['register_decoder'](c, select, enable=None)`

`write_i = enable & (destination == i)`

Wire enable to the common write request. At a stable address, precisely one strobe is high during a write. Hold the address stable around the active capture edge.

[decoder](../blocks/arithmetic.py#L73-L79) · `binary_decoders` · 358 MOSFETs · 18,000 ticks

`python3 -B -m ledger check register_decoder`

### opcode_decoder

Give each binary opcode its own control line.

`kit['opcode_decoder'](c, select, enable=None)`

`op[i] = enable & (opcode == i)`

Four input bits give sixteen output lines in numeric order. A missing enable means continuous decode. Gate side effects until the decoded word settles.

[decoder](../blocks/arithmetic.py#L73-L79) · `binary_decoders` · 358 MOSFETs · 18,000 ticks

`python3 -B -m ledger check opcode_decoder`

### encoder

Compress a one-hot input vector into a binary index and a validity bit.

`kit['encoder'](c, bits)`

`index = bitwise_OR(i for all asserted bits[i]), valid = OR(bits)`

Use at least two inputs. Multiple asserted positions combine their indices and may create a spurious code. Use valid to distinguish zero input from position zero.

[encoder](../blocks/arithmetic.py#L84-L87) · `encoders` · 194 MOSFETs · 14,000 ticks

`python3 -B -m ledger check encoder`

### priority_encoder

Return the largest asserted input index and a validity bit.

`kit['priority_encoder'](c, bits)`

`index = max({i | bits[i]=1} union {0}), valid = OR(bits)`

The selection tree favors the upper half at each level. It pads unused inputs with zeros up to the next power of two. Ignore index when valid is low.

[priority_encoder](../blocks/arithmetic.py#L89-L95) · `encoders` · 194 MOSFETs · 14,000 ticks

`python3 -B -m ledger check priority_encoder`

### magnitude

Compare two nonempty unsigned words of equal width.

`kit['magnitude'](c, a, b)`

`(lt,eq,gt) = (a<b, a==b, a>b)`

The scan starts at bit zero. Each higher differing bit overrides the earlier comparison. For equal inputs only eq is asserted.

[magnitude](../blocks/arithmetic.py#L100-L107) · `magnitude_zero` · 164 MOSFETs · 11,000 ticks

`python3 -B -m ledger check magnitude`

### zero_detector

Determine whether every bit in a word is clear.

`kit['zero_detector'](c, bits)`

`zero = !OR(bits)`

The reduction tree pairs adjacent terms and forwards a lone remainder. It accepts any positive width. Evaluate once the input bus has settled.

[zero](../blocks/arithmetic.py#L97-L98) · `magnitude_zero` · 164 MOSFETs · 11,000 ticks

`python3 -B -m ledger check zero_detector`

## STORAGE

### sr_latch

Store a single bit using two cross-coupled NOR gates.

`kit['sr_latch'](c, s, r, out=None)`

`q=!(qb | r), qb=!(q | s)`

Set and reset are active high. Both low retain a settled state. Both high force both outputs low. Simultaneous release from that condition has an indeterminate final bit.

[Circuit.sr](../blocks/core.py#L153-L157) · `sr_latch` · 8 MOSFETs · 6,000 ticks

`python3 -B -m ledger check sr_latch`

### d_latch

Track data while enable is high and preserve the last settled bit when enable falls.

`kit['d_latch'](c, d, en, out=None)`

`q' = mux(en,q,d)`

A transmission gate admits data and a second gate closes the feedback loop through a buffer. Allow data to settle before closing the latch.

[Circuit.latch](../blocks/core.py#L158-L163) · `data_storage` · 60 MOSFETs · 2,737 ticks

`python3 -B -m ledger check d_latch`

### d_flip_flop

Transfer a bit on a rising clock edge through two complementary level-sensitive latches.

`kit['d_flip_flop'](c, d, clk, out=None)`

`low = !(clk | lag), high = clk & lag, q' = d sampled before the rising edge`

Two buffers generate lag. The first latch is transparent during low and the second during high. The SDK starts a fresh phase pair after each group of three flip-flops on a clock.

[Circuit.dff](../ledger/network.py#L27-L32) · `data_storage` · 60 MOSFETs · 2,737 ticks

`python3 -B -m ledger check d_flip_flop`

### jk_flip_flop

Capture a bit with independent set and clear inputs and a toggle mode.

`kit['jk_flip_flop'](c, j, k, clk, reset)`

`q' = !reset & ((j & !q) | (!k & q))`

For JK at a rising edge, 00 holds, 10 sets, 01 clears and 11 toggles. An asserted synchronous reset wins over all four choices.

[jk](../blocks/logic.py#L7-L9) · `jk_t_shift` · 278 MOSFETs · 9,237 ticks

`python3 -B -m ledger check jk_flip_flop`

### t_flip_flop

Toggle a stored bit on enabled rising edges.

`kit['t_flip_flop'](c, t, clk, reset)`

`q' = !reset & (q ^ t)`

Holding t high gives one output cycle per two rising clock edges after initialization. Reset clears the bit on a rising edge.

[toggle](../blocks/logic.py#L11-L13) · `jk_t_shift` · 278 MOSFETs · 9,237 ticks

`python3 -B -m ledger check t_flip_flop`

### shift_register

Advance a serial bit through a chain of rising-edge storage stages.

`kit['shift_register'](c, bit, clk, reset, length=4)`

`q'[0]=!reset & bit, q'[i]=!reset & q[i-1] for i>0`

Choose a positive length. The default has four stages. A sampled input appears at stage zero on the first edge and at stage three on the fourth.

[shift_register](../blocks/logic.py#L15-L17) · `jk_t_shift` · 278 MOSFETs · 9,237 ticks

`python3 -B -m ledger check shift_register`

### sram_6t

Store a complementary pair in two cross-coupled CMOS inverters and expose it through two access devices.

`kit['sram_6t'](c, word, bit, complement, initial=0)`

`hold => q=!qb and qb=!q, word=1 joins (q,qb) to (bit,complement)`

Use initial 0 or 1. The pull-down, access and pull-up drive factors are 4, 2 and 1. A precharged bit line can raise a stored low during a read.

[sram_cell](../ledger/memory.py#L108-L114) · `sram_scratchpad_16x4` · 714 MOSFETs · 40,000 ticks

`python3 -B -m ledger check sram_6t`

### dram_1t1c

Store one bit as voltage on a capacitor behind a word-line access transistor.

`kit['dram_1t1c'](c, word, bit, capacitance=30, drive=2)`

`Qcell=Ccell*(Vcell-VSS), dQnode/dt=-Ichannel_out`

The default capacitor is 30 fF. Node charge also includes device and shunt contributions. Reading shares charge with the line and requires restoration for repeated access.

[dram_cell](../ledger/memory.py#L153-L156) · `dram_1t1c` · 78 MOSFETs · 12,000 ticks

`python3 -B -m ledger check dram_1t1c`

### dram_3t

Write a capacitive node and let its voltage control a separate two-transistor read path.

`kit['dram_3t'](c, write_data, write, read_bit, read, capacitance=12)`

`Qcap=C*(Vstore-VSS), discharge enabled when read & stored_high`

The default storage capacitor is 12 fF. Precharge read_bit externally. A stored high can discharge that line during read. The returned node is the storage gate.

[dynamic_cell](../ledger/memory.py#L137-L141) · `dynamic_register_3t` · 26 MOSFETs · 36,000 ticks

`python3 -B -m ledger check dram_3t`

### dynamic_register

Store one dynamic cell per input bit and return both the sensed word and its storage nodes.

`kit['dynamic_register'](c, data, write, pre, read)`

`pre=1 and read=0 => line approaches VDD, out[i]=!line[i]`

Each cell has a 10 fF read-line load in addition to its storage capacitor. Release precharge before enabling read. The output inverter restores positive data polarity.

[dynamic_register](../ledger/memory.py#L143-L151) · `dynamic_register_3t` · 26 MOSFETs · 36,000 ticks

`python3 -B -m ledger check dynamic_register`

## ALU

### half_adder

Add two single bits and expose a sum and a carry.

`kit['half_adder'](c, a, b)`

`sum=a^b, carry=a&b, a+b=sum+2*carry`

The first output is the low bit. Use the second output as the carry into a more significant stage.

[half_adder](../blocks/arithmetic.py#L109-L110) · `half_full_adders` · 72 MOSFETs · 8,000 ticks

`python3 -B -m ledger check half_adder`

### full_adder

Add two bits and a carry from the preceding position.

`kit['full_adder'](c, a, b, cin)`

`p=a^b, sum=p^cin, cout=(a&b) | (p&cin)`

Two half adders feed an OR gate. Both paths contribute to cout. The exact bit identity is a+b+cin=sum+2\*cout.

[full_adder](../blocks/arithmetic.py#L112-L115) · `half_full_adders` · 72 MOSFETs · 8,000 ticks

`python3 -B -m ledger check full_adder`

### carry_terms

Calculate each bit position's carry propagate and generate signals.

`kit['carry_terms'](c, a, b)`

`P[i]=a[i]^b[i], G[i]=a[i]&b[i]`

Use equal positive widths. The first returned array contains propagate signals and the second contains generate signals. An incoming carry affects the next stage exactly when P is high.

[carry_terms](../blocks/arithmetic.py#L117-L119) · `ripple_generate_propagate` · 200 MOSFETs · 12,000 ticks

`python3 -B -m ledger check carry_terms`

### ripple_adder

Add equal-width words by passing each stage's carry to the next higher bit.

`kit['ripple_adder'](c, a, b, carry=None)`

`c[i+1]=G[i] | (P[i]&c[i]), sum[i]=P[i]^c[i]`

Carry defaults to zero. The return values are the low n sum bits and c[n]. A long chain of propagate bits can delay the final carry.

[ripple_adder](../blocks/arithmetic.py#L130-L131) · `accumulator_feedback` · 754 MOSFETs · 8,737 ticks

`python3 -B -m ledger check ripple_adder`

### twos_complement

Negate a nonempty word at its original width.

`kit['twos_complement'](c, a)`

`result = (-a) mod 2**n = ((a ^ (2**n-1))+1) mod 2**n`

Invert every bit and increment. The most negative signed value maps to its own bit pattern. This builder discards the final carry.

[twos_complement](../blocks/arithmetic.py#L141-L143) · `twos_complement_subtractor` · 308 MOSFETs · 20,000 ticks

`python3 -B -m ledger check twos_complement`

### subtractor

Subtract a word and an optional incoming borrow.

`kit['subtractor'](c, a, b, borrow=None)`

`diff=(a-b-borrow) mod 2**n, borrow_out=(a < b+borrow)`

The adder receives inverted b and the complement of borrow. Invert the final carry to recover borrow_out. An omitted borrow means zero.

[subtractor](../blocks/arithmetic.py#L145-L147) · `twos_complement_subtractor` · 308 MOSFETs · 20,000 ticks

`python3 -B -m ledger check subtractor`

### bitwise_array

Produce four word-wide logic results in parallel.

`kit['bitwise_array'](c, a, b)`

`outputs = (a & b, a | b, a ^ b, a ^ (2**n-1))`

Both operands must have the same nonzero width. The final word inverts a. Each lane operates independently of all other bit positions.

[bitwise](../blocks/arithmetic.py#L149-L151) · `bitwise_array` · 120 MOSFETs · 7,000 ticks

`python3 -B -m ledger check bitwise_array`

### shifter

Shift an entire word by a binary distance in either direction.

`kit['shifter'](c, bits, amount, right, arithmetic=None)`

`y[i]=bits[i+distance] for right shifts or bits[i-distance] for left shifts, with out-of-range bits filled`

Stage j moves 2\*\*j positions when amount[j] is set. Arithmetic right shifts copy the original sign into vacated positions. Every other mode inserts zeros.

[shifter](../blocks/arithmetic.py#L163-L166) · `barrel_shift_rotate` · 740 MOSFETs · 16,000 ticks

`python3 -B -m ledger check shifter`

### rotator

Bring every bit that leaves one end of the word back in at the opposite end.

`kit['rotator'](c, bits, amount, right)`

`y[i] = bits[(i+delta) mod n], delta=distance for right and -distance for left`

Choose a positive width n. The stage structure supports non-power-of-two widths. A right rotation by n+1 produces a right rotation by one.

[rotator](../blocks/arithmetic.py#L168-L169) · `barrel_shift_rotate` · 740 MOSFETs · 16,000 ticks

`python3 -B -m ledger check rotator`

### rotate_link

Include the carry or link bit in the rotation ring.

`kit['rotate_link'](c, bits, link, amount, right)`

`ring = bits followed by link, new[i]=ring[(i+delta) mod (n+1)]`

Positive delta rotates right. Return the first n positions and the new link at index n. A one-place left rotation sends the old top bit into link.

[rotate_link](../blocks/arithmetic.py#L171-L174) · `barrel_shift_rotate` · 740 MOSFETs · 16,000 ticks

`python3 -B -m ledger check rotate_link`

### bcd_adjust

Correct the four low bits of a decimal digit operation and report the decimal carry or borrow.

`kit['bcd_adjust'](c, digit, carry, subtract=None)`

`change=carry | (!subtract & (digit>9)), corrected=(digit+change*(6-12*subtract)) mod 16`

Supply the binary carry after addition or the binary borrow after subtraction. The decimal interpretation assumes valid decimal input digits. Omitted subtract selects addition.

[bcd_adjust](../blocks/arithmetic.py#L176-L185) · `bcd_adjust` · 238 MOSFETs · 30,000 ticks

`python3 -B -m ledger check bcd_adjust`

### add_subtract

Use one adder for word addition and subtraction and expose five status bits.

`kit['add_subtract'](c, a, b, subtract, carry_in)`

`b_eff=b ^ (subtract*(2**n-1)), total=a+b_eff+(carry_in ^ subtract), y=total mod 2**n`

On subtraction carry_in is the incoming borrow. Flags are carry, zero, sign, signed overflow and borrow. The borrow flag is subtract & !carry.

[arithmetic](../blocks/arithmetic.py#L187-L193) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check add_subtract`

### flag_latches

Hold a group of five status bits under one shared level enable.

`kit['flag_latches'](c, flags, enable)`

`flags_out'[i]=mux(enable,flags_out[i],flags[i]) for i=0..4`

Exactly five input nodes are required. The builder preserves their order. When driven by add_subtract this is C,Z,N,V,B. The ID4 four-flag interface uses Z,C,N,V.

[flag_latches](../blocks/arithmetic.py#L195-L197) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check flag_latches`

### carry_link_latch

Preserve the extra bit from an addition or a shift for use by the next operation.

`kit['carry_link_latch'](c, d, en, out=None)`

`C' = mux(en,C,d)`

Drive d from the selected carry or outgoing shift bit. Close en before the next data change. Initialize the cell by enabling it with d at the desired starting value.

[Circuit.latch](../blocks/core.py#L158-L163) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check carry_link_latch`

### zero_latch

Keep the most recent enabled zero test available to branch logic.

`kit['zero_latch'](c, d, en, out=None)`

`Z' = mux(en,Z,d), d = (result == 0) when driven by zero_detector`

Connect d to the already computed predicate. A disabled latch retains the earlier test through operations that preserve the zero flag.

[Circuit.latch](../blocks/core.py#L158-L163) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check zero_latch`

### sign_latch

Retain the sign bit of an enabled operation.

`kit['sign_latch'](c, d, en, out=None)`

`N' = mux(en,N,d), d = result[n-1] for an n-bit signed word`

The latch stores the raw high bit. A signed less-than test after subtraction can combine N with the separately held overflow bit.

[Circuit.latch](../blocks/core.py#L158-L163) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check sign_latch`

### overflow_latch

Keep a signed overflow indication until the next enabled update.

`kit['overflow_latch'](c, d, en, out=None)`

`V' = mux(en,V,d), d = !(sign_a ^ sign_b_eff) & (sign_a ^ sign_result) for addition of effective operands`

Use the complemented second operand for subtraction. Drive the latch with the computed overflow condition. The outgoing unsigned carry has a separate role.

[Circuit.latch](../blocks/core.py#L158-L163) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check overflow_latch`

### borrow_latch

Record whether a subtraction required borrowing from a more significant position.

`kit['borrow_latch'](c, d, en, out=None)`

`B' = mux(en,B,d), d = subtract & !carry_out for add_subtract`

For a chained subtraction, pass the retained borrow to the higher word's borrow input. Gate updates with en when other instructions must preserve it.

[Circuit.latch](../blocks/core.py#L158-L163) · `alu_flag_latches` · 418 MOSFETs · 29,000 ticks

`python3 -B -m ledger check borrow_latch`

## DATAPATH

### accumulator

Store a four-bit operand or write an ALU result back into the same register.

`kit['accumulator'](c, data, feedback, writeback, load, clk, reset, out=None)`

`acc' = 0 on reset, otherwise mux(load,acc,mux(writeback,data,feedback))`

Supply two four-bit words. Writeback selects the source and load enables capture at the rising edge. An optional output bus allows the feedback path to be wired before construction.

[accumulator](../blocks/datapath.py#L23-L25) · `accumulator_feedback` · 754 MOSFETs · 8,737 ticks

`python3 -B -m ledger check accumulator`

### temporary_register

Hold an operand stable while the external data bus changes.

`kit['temporary_register'](c, data, load, clk, reset=None, out=None)`

`q' = mux(load,q,data) on the rising edge unless reset clears q`

Width follows data. An optional output bus must have the same width. Leaving reset unconnected removes the reset gate.

[register](../blocks/datapath.py#L14-L21) · `accumulator_feedback` · 754 MOSFETs · 8,737 ticks

`python3 -B -m ledger check temporary_register`

### register_file

Build a register bank with one decoded write port and two combinational read ports.

`kit['register_file'](c, data, destination, source, index, write, clk, reset)`

`R[i]'=mux(write & (i==destination),R[i],data) unless reset, reads=(R[source],R[index])`

The three address buses share a positive width n and select among 2\*\*n words. Reset clears every word at a rising edge. A read reflects a write after the new state propagates.

[register_file](../blocks/datapath.py#L38-L42) · `general_index_file` · 1260 MOSFETs · 9,737 ticks

`python3 -B -m ledger check register_file`

### memory_data_register

Capture a word in transit between the local bus and memory.

`kit['memory_data_register'](c, bus, memory, read, write, clk, reset)`

`q'=0 on reset, otherwise mux(read | write,q,mux(read,bus,memory))`

The rising edge captures memory during a read and the bus during a write. If read and write are high together, memory wins. Both low hold the previous word.

[memory_data_register](../blocks/datapath.py#L44-L45) · `memory_data_io` · 348 MOSFETs · 6,737 ticks

`python3 -B -m ledger check memory_data_register`

### io_latches

Hold the values driven onto an output port between writes.

`kit['io_latches'](c, data, write)`

`port'[i] = mux(write,port[i],data[i])`

A high write level makes every latch transparent. Return write low after the data stabilizes. The port requires at least one data bit.

[io_latches](../blocks/datapath.py#L52-L54) · `memory_data_io` · 348 MOSFETs · 6,737 ticks

`python3 -B -m ledger check io_latches`

### memory_address_register

Keep a memory address fixed during a transaction.

`kit['memory_address_register'](c, data, load, clk, reset=None, out=None)`

`address' = mux(load,address,data) unless reset clears it`

Width follows the supplied data bus. Capture occurs at a rising clock edge. Supply the optional reset to establish address zero synchronously.

[register](../blocks/datapath.py#L14-L21) · `address_pointer_bank_page` · 444 MOSFETs · 7,237 ticks

`python3 -B -m ledger check memory_address_register`

### bank_register

Retain an independently selected memory bank while the low address changes.

`kit['bank_register'](c, data, load, clk, reset=None, out=None)`

`bank' = mux(load,bank,data) unless reset clears it`

Connect only the desired bank bits to data. This generic clocked register stores exactly that width. The downstream decoder determines which bank becomes active.

[register](../blocks/datapath.py#L14-L21) · `address_pointer_bank_page` · 444 MOSFETs · 7,237 ticks

`python3 -B -m ledger check bank_register`

### page_register

Preserve a page selector across accesses within the page.

`kit['page_register'](c, data, load, clk, reset=None, out=None)`

`page' = mux(load,page,data) unless reset clears it`

Use a separate load signal to change pages independently of the page offset. The caller supplies the selector width and combines the result with other address fields.

[register](../blocks/datapath.py#L14-L21) · `address_pointer_bank_page` · 444 MOSFETs · 7,237 ticks

`python3 -B -m ledger check page_register`

### address_registers

Capture a data pointer, bank and page from one shared input bus.

`kit['address_registers'](c, bus, address_write, bank_write, page_write, clk, reset, upper_width=2)`

`pointer_input=bus, bank_input=page_input=bus[0..upper_width-1]`

The selectors take the least significant bits even when used as upper address fields. Their write enables are independent. Synchronous reset clears all three. Return order is pointer, bank, page.

[address_registers](../blocks/datapath.py#L47-L50) · `address_pointer_bank_page` · 444 MOSFETs · 7,237 ticks

`python3 -B -m ledger check address_registers`

## FLOW

### program_counter

Store a program address and expose the next sequential address and its wrap indication.

`kit['program_counter'](c, target, run, jump, skip, clk, reset)`

`s=(pc+1+skip) mod 2**n, pc'=0 on reset, otherwise mux(run,pc,mux(jump,s,target))`

Width follows target. Return order is pc, successor, wrap. The sequential path keeps computing during a hold or jump. The rising edge captures the chosen value.

[program_counter](../blocks/datapath.py#L81-L85) · `program_flow` · 696 MOSFETs · 12,737 ticks

`python3 -B -m ledger check program_counter`

### incrementer

Form the next sequential address with optional single-instruction skip.

`kit['incrementer'](c, pc, skip=None)`

`total=pc+1+skip, successor=total mod 2**n, wrap=(total>=2**n)`

An omitted skip counts by one. Assert skip to count by two. The wrap bit describes overflow out of the most significant position.

[incrementer](../blocks/datapath.py#L56-L61) · `program_flow` · 696 MOSFETs · 12,737 ticks

`python3 -B -m ledger check incrementer`

### branch_skip

Choose and optionally invert a status predicate, then qualify a branch or skip request.

`kit['branch_skip'](c, flags, condition, invert, branch, skip)`

`passed=[Z,C,N,V,B,N^V,(N^V)|Z,1][condition] ^ invert, taken=passed & branch, omitted=passed & skip & !branch`

Use a five-bit flag bus in Z,C,N,V,B order and a three-bit condition. A branch request takes priority when both requests are asserted. Outputs follow the equation order.

[conditional_branch](../blocks/datapath.py#L63-L68) · `program_flow` · 696 MOSFETs · 12,737 ticks

`python3 -B -m ledger check branch_skip`

### next_pc

Resolve reset, hold, jump and sequential advance before driving a program register.

`kit['next_pc'](c, pc, target, run, jump, skip, reset)`

`s=(pc+1+skip) mod 2**n, d=0 on reset, otherwise mux(run,pc,mux(jump,s,target))`

This combinational builder returns d, s and the sequential carry. A low run signal holds pc unless reset is active. The generic builder accepts an already computed jump target.

[next_pc](../blocks/datapath.py#L75-L79) · `program_flow` · 696 MOSFETs · 12,737 ticks

`python3 -B -m ledger check next_pc`

### jump_target

Select an absolute, indirect, return or relative address.

`kit['jump_target'](c, sequential, immediate, indirect, stack_top, select)`

`target=[immediate,indirect,stack_top,(sequential+immediate) mod 2**n][select]`

Use a two-bit selector and equally wide addresses. For a negative relative offset, sign-extend the immediate to n bits before calling. The addition starts at sequential.

[branch_target](../blocks/datapath.py#L70-L72) · `jump_target` · 552 MOSFETs · 12,000 ticks

`python3 -B -m ledger check jump_target`

### call_stack

Keep nested return addresses in a finite stack of clocked registers.

`kit['call_stack'](c, address, push, pop, clk, reset, depth=3)`

`top=0 if sp==0 else words[sp-1], accepted push writes words[sp] before sp advances`

Outputs are pointer, top, empty, full and accepted pop. Capture the return address from top before the pop edge. Full pushes, empty pops and simultaneous push/pop requests hold state.

[call_stack](../blocks/datapath.py#L108-L113) · `hardware_call_stack` · 1454 MOSFETs · 14,737 ticks

`python3 -B -m ledger check call_stack`

### stack_pointer

Count occupied stack slots and generate a write strobe for each slot.

`kit['stack_pointer'](c, push, pop, clk, reset, depth)`

`up=push & !pop & !full & !reset, down=pop & !push & !empty & !reset, sp'=0 on reset else sp+up-down`

Depth must be positive. The pointer represents every occupancy from zero through depth. Return order is pointer, write strobes, accepted pop, empty, full.

[stack_pointer](../blocks/datapath.py#L101-L106) · `hardware_call_stack` · 1454 MOSFETs · 14,737 ticks

`python3 -B -m ledger check stack_pointer`

## CONTROL

### instruction_register

Latch a complete instruction and hold it stable during decode.

`kit['instruction_register'](c, data, clk, load, reset)`

`ir' = 0 on reset, otherwise mux(load,ir,data)`

Use a nonempty instruction bus. A rising edge captures all enabled bits together. Synchronous reset wins over load.

[instruction_register](../blocks/control.py#L20-L23) · `instruction_decode` · 418 MOSFETs · 17,737 ticks

`python3 -B -m ledger check instruction_register`

### instruction_decoder

Raise the instruction control line associated with the current opcode.

`kit['instruction_decoder'](c, op, enable=None)`

`line[i] = enable & (op == i) for 0 <= i < 2**len(op)`

The opcode must contain at least one bit. If enable is omitted, decode remains active. Output indices follow the unsigned opcode value.

[instruction_decoder](../blocks/control.py#L26-L28) · `instruction_decode` · 418 MOSFETs · 17,737 ticks

`python3 -B -m ledger check instruction_decoder`

### microcode_rom

Translate a microaddress into a fixed control word using decoded rows and OR trees.

`kit['microcode_rom'](c, address, words, width)`

`out[j] = OR(row[i] for i where bit j of words[i] is 1)`

Provide one nonnegative word per address, each smaller than 2\*\*width. Empty OR trees receive a buffered low level. Reading is combinational.

[microcode_rom](../blocks/control.py#L31-L35) · `microprogram` · 414 MOSFETs · 14,737 ticks

`python3 -B -m ledger check microcode_rom`

### microprogram_counter

Select the next microinstruction by holding, stepping or jumping.

`kit['microprogram_counter'](c, target, clk, run, jump, reset)`

`uPC'=0 on reset, otherwise mux(jump,(uPC+run) mod 2**n,target)`

A jump loads target even with run low. Reset has highest priority. Width follows the nonempty target bus.

[microprogram_counter](../blocks/control.py#L38-L41) · `microprogram` · 414 MOSFETs · 14,737 ticks

`python3 -B -m ledger check microprogram_counter`

### control_gating

Expose selected control bits during a permitted clock phase.

`kit['control_gating'](c, word, phase, enable, inhibit)`

`strobe=phase & enable & !inhibit, y[i]=word[i] & strobe`

Inhibit forces every line low. The network is combinational. Keep the control word and qualifiers stable through the active phase.

[control_gates](../blocks/control.py#L54-L56) · `microprogram` · 414 MOSFETs · 14,737 ticks

`python3 -B -m ledger check control_gating`

### timing_sequencer

Circulate a single active timing bit through a ring of flip-flops.

`kit['timing_sequencer'](c, clk, run, reset, stages=4)`

`q'[i]=mux(run,q[i],q[(i-1) mod stages]) when reset is low`

A rising clock edge with reset high seeds stage zero and clears all others. A high run input then advances the single high bit around the ring.

[timing_sequencer](../blocks/control.py#L44-L51) · `timing_sequencer` · 230 MOSFETs · 8,737 ticks

`python3 -B -m ledger check timing_sequencer`

### phase_generator

Split a clock into two mutually inhibited phases with a settling interval between them.

`kit['phase_generator'](c, clk)`

`low=!(clk | delay(high)), high=!(!clk | delay(low))`

Each feedback delay contains two buffers. The low phase follows the low half-cycle and the high phase follows the high half-cycle. Check actual nonoverlap under the intended loading.

[phase_generator](../blocks/control.py#L59-L63) · `phase_splitter` · 74 MOSFETs · 3,237 ticks

`python3 -B -m ledger check phase_generator`

### clock_distribution

Fan out a clock through a balanced binary tree of noninverting buffers.

`kit['clock_distribution'](c, clk, depth=2)`

`leaf_count=2**depth, path_length=depth buffers`

Depth starts at one. Every leaf has the same logical depth. Unequal capacitive loading can change arrival times even when the connection wires are ideal.

[clock_distribution](../blocks/control.py#L66-L71) · `phase_splitter` · 74 MOSFETs · 3,237 ticks

`python3 -B -m ledger check clock_distribution`

### interrupt_controller

Arbitrate enabled interrupt requests and grant the highest active index.

`kit['interrupt_controller'](c, requests, enables, global_enable)`

`pending[i]=requests[i] & enables[i] & global_enable, valid=OR(pending), grants[i]=valid & (vector==i)`

Supply equal buses of at least two bits. Outputs are valid, winning index and one-hot grants. An empty pending set yields all zeros. Hold requests externally until accepted.

[interrupt_controller](../blocks/control.py#L81-L85) · `interrupt_controller` · 192 MOSFETs · 38,000 ticks

`python3 -B -m ledger check interrupt_controller`

### interrupt_enables

Store one enable bit for each interrupt source.

`kit['interrupt_enables'](c, bits, write, reset)`

`enable'[i] = mux(write | reset,enable[i],bits[i] & !reset)`

These latches track the input during write. Active-high reset opens every latch and forces its data low even when write is low.

[interrupt_enables](../blocks/control.py#L74-L78) · `interrupt_controller` · 192 MOSFETs · 38,000 ticks

`python3 -B -m ledger check interrupt_enables`

### reset_synchronizer

Assert reset asynchronously and release it through successive rising-edge samples.

`kit['reset_synchronizer'](c, asynchronous, clk, stages=2)`

`asynchronous=1 clears all stages, otherwise q'[0]=1 and q'[i]=q[i-1], reset_out=!q[last]`

Use at least two stages. After a full clear, release takes that many qualified rising edges. A physical metastability failure rate requires a separate stochastic model.

[reset_synchronizer](../blocks/control.py#L97-L102) · `reset_synchronizer` · 148 MOSFETs · 5,737 ticks

`python3 -B -m ledger check reset_synchronizer`

## MEMORY

### mask_rom

Read a fixed instruction word by conditionally discharging precharged bit lines.

`kit['mask_rom'](c, address, select, pre, words, width=8, fuses=False)`

`selected row i discharges column j when ((words[i] >> j) & 1) == 0`

Provide 2\*\*len(address) words. Precharge high with select low, release precharge, then enable select. Default columns carry 12 fF loads and use fixed NMOS pull-downs at zero positions.

[instruction_rom](../ledger/memory.py#L184-L199) · `mask_rom_8x8` · 170 MOSFETs · 12,000 ticks

`python3 -B -m ledger check mask_rom`

### prom

Build a read-only transistor array from an already programmed fuse image.

`kit['prom'](c, address, select, pre, image)`

`image_after_pulse[row] = image_before_pulse[row] | links`

FuseImage starts at zero. A zero retains a 60 ohm ground link and a one omits that link. The builder snapshots the image. Rebuild the circuit after programming more bits.

[prom](../ledger/memory.py#L201-L203) · `prom_fuse_8x8` · 200 MOSFETs · 12,000 ticks

`python3 -B -m ledger check prom`

### scratchpad

Build a differential SRAM array with word-line drivers, write paths and sense amplifiers.

`kit['scratchpad'](c, address, data, select, pre, write, sense, initial=None)`

`rows=2**len(address), columns=len(data), selected_word=contents[address] during a settled read`

Return values are sensed data, cell pairs, word lines and bit-line pairs. Precharge with select low, then release precharge. For a write, drive data before selecting the row. For a read, develop a differential before enabling sense.

[scratchpad](../ledger/memory.py#L121-L135) · `sram_scratchpad_16x4` · 714 MOSFETs · 40,000 ticks

`python3 -B -m ledger check scratchpad`

### word_lines

Decode a binary address and drive the matching physical row.

`kit['word_lines'](c, address, enable, drive=3)`

`wl[i]=enable & AND(address[j] == ((i >> j) & 1) for each j)`

Supply at least one address bit. The tree shares common partial products. The final complementary drivers use the requested drive factor, which defaults to three.

[word_lines](../ledger/memory.py#L73-L78) · `sram_scratchpad_16x4` · 714 MOSFETs · 40,000 ticks

`python3 -B -m ledger check word_lines`

### precharge

Pull a bit line high and optionally equalize it with a complementary line.

`kit['precharge'](c, bit, precharge_bar, complement=None, drive=2)`

`precharge_bar=0 => Vbit and Vcomplement approach VDD`

The control is active low. When a complement is present, a PMOS also links the pair during charging. Release the control before a write driver pulls either line low.

[precharge](../ledger/memory.py#L80-L85) · `sram_scratchpad_16x4` · 714 MOSFETs · 40,000 ticks

`python3 -B -m ledger check precharge`

### write_driver

Drive a memory data line and optionally its complement during a write window.

`kit['write_driver'](c, data, write, bit, complement=None, drive=4)`

`write=1 => bit=data and complement=!data, write=0 => drivers released`

The default drive factor is four. The function returns the primary bit node. Set data before activating the word line and release the word line before disabling the driver.

[write_driver](../ledger/memory.py#L87-L95) · `sram_scratchpad_16x4` · 714 MOSFETs · 40,000 ticks

`python3 -B -m ledger check write_driver`

### sense_amplifier

Amplify a small difference between bit lines into a pair of logic outputs.

`kit['sense_amplifier'](c, bit, complement, sense)`

`sense=0 => (y,yb)=(0,0), after resolution y=(Vbit>Vcomplement) and yb=!y`

Develop a nonzero differential before enabling the common tail device. Positive feedback regenerates the difference. Equal inputs leave the decision indeterminate. Read the separate output nodes after settling.

[sense_amplifier](../ledger/memory.py#L97-L106) · `sense_amplifier` · 15 MOSFETs · 3,720 ticks

`python3 -B -m ledger check sense_amplifier`

### dram_column

Store one bit per addressed row on a shared dynamic memory column.

`kit['dram_column'](c, address, data, select, pre, write, sense)`

`rows=2**len(address), decision=sign(Vbit-Vcomplement) after charge sharing`

Return values are bit, complement and cell nodes. The pair has 24 fF loads and the cells use 30 fF capacitors. Precharge near half supply, select a row, then sense while the cell remains connected to restore charge.

[dram_column](../ledger/memory.py#L176-L182) · `dram_1t1c` · 78 MOSFETs · 12,000 ticks

`python3 -B -m ledger check dram_column`

### restoring_sense

Regenerate a bit-line differential directly on the two lines and recharge the selected cell.

`kit['restoring_sense'](c, bit, complement, sense)`

`sense=1 and Vbit>Vcomplement => (Vbit,Vcomplement) approaches (VDD,VSS)`

Reversing the initial differential reverses the final rails. Keep precharge off during amplification. Disconnect the selected cell after restoration and before the next equalization.

[restoring_sense](../ledger/memory.py#L158-L164) · `dram_1t1c` · 78 MOSFETs · 12,000 ticks

`python3 -B -m ledger check restoring_sense`

### half_precharge

Bias and equalize a differential memory pair near half the supply.

`kit['half_precharge'](c, bit, complement, pre)`

`Vref approximately (VDD+VSS)/2 under balanced drive and load`

An active-high pre signal connects a switched divider through transmission gates and equalizes the pair. Both divider resistors are 300 ohms. The returned reference node can move with load.

[half_precharge](../ledger/memory.py#L166-L174) · `dram_1t1c` · 78 MOSFETs · 12,000 ticks

`python3 -B -m ledger check half_precharge`

### timer

Count down a preset value and issue a registered expiry signal, with optional automatic reload.

`kit['timer'](c, clk, preset, load, run, periodic, reset)`

`hit=run & (q==1), tick'=hit & !load & !reset, q'=0 on reset else mux(load | (hit & periodic),max(0,q-run),preset)`

A load suppresses the expiry signal on the same edge. A zero count stays zero until loaded. In periodic mode a preset of one can keep tick asserted across successive enabled edges.

[timer](../blocks/control.py#L125-L133) · `timer` · 422 MOSFETs · 14,737 ticks

`python3 -B -m ledger check timer`

### prescaler

Emit a registered tick every divisor enabled rising edges.

`kit['prescaler'](c, clk, run, reset, divisor)`

`q'=0 on reset else (q+run) mod divisor, tick'=!reset & run & (q==divisor-1)`

Choose a divisor of at least two. The counter uses bit_length(divisor-1) bits. Reset initializes the count to zero. A pause holds the count and clears the next tick.

[prescaler](../blocks/control.py#L115-L122) · `prescaler` · 262 MOSFETs · 12,737 ticks

`python3 -B -m ledger check prescaler`

### ripple_counter

Build a binary counter from cascaded transmission-gate toggle stages.

`kit['ripple_counter'](c, clk, reset, width=4)`

`settled q'=(q+1) mod 2**width per input rising edge with reset low`

An inverted input clock drives the first falling-edge stage. Each later stage toggles on a falling transition of the preceding bit. Allow the ripple to settle before interpreting the word.

[ripple_counter](../ledger/timing.py#L18-L27) · `ripple_counter` · 84 MOSFETs · 18,737 ticks

`python3 -B -m ledger check ripple_counter`

## INTERCONNECT

### data_bus

Let one selected four-bit source drive a common data bus.

`kit['data_bus'](c, words, select, enable, park=True)`

`enabled => bus=words[select], disabled with park => bus=0`

Supply one four-bit word per address. The default parking transistors pull released lines low. Disabling park leaves the bus undriven when all sources release it.

[data_bus](../ledger/routing.py#L25-L28) · `ideal_interconnect` · 326 MOSFETs · 32,000 ticks

`python3 -B -m ledger check data_bus`

### address_bus

Route a selected eight-bit address onto shared address lines.

`kit['address_bus'](c, words, select, enable, park=True)`

`bus[j]=words[select][j] for j=0..7 while enable=1`

Use 2\*\*len(select) equally sized address words. With park enabled, disabling the bus discharges the lines toward zero. Allow the decoder and output stages to settle before using the address.

[address_bus](../ledger/routing.py#L31-L34) · `ideal_interconnect` · 326 MOSFETs · 32,000 ticks

`python3 -B -m ledger check address_bus`

### control_lines

Give multiple consumers access to one group of ideal control wires.

`kit['control_lines'](c, drivers, fanout=2)`

`tap[k][i] and drivers[i] identify the same electrical node`

Provide existing signal nodes and positive fanout. Each tap is a separate list of node names. Loads connected at any tap contribute to the same electrical node.

[control_lines](../ledger/routing.py#L7-L10) · `ideal_interconnect` · 326 MOSFETs · 32,000 ticks

`python3 -B -m ledger check control_lines`

### loaded_bus

Route a selected word over a shared bus with explicit per-line capacitance and pull-down resistance.

`kit['loaded_bus'](c, words, select, enable, bias=80000.0)`

`bare RC decay V(t)=V0*exp(-t/(R*C)), backward Euler Vnext=Vnow/(1+dt/(R*C))`

The default 80 kilohm resistor and 3 fF capacitor give a bare time constant of 240 ps. Driver charge and attached loads also affect the simulated transient. The data width follows the source words.

[shared_bus](../blocks/datapath.py#L131-L138) · `internal_interconnect` · 298 MOSFETs · 68,000 ticks

`python3 -B -m ledger check loaded_bus`

### loaded_control_lines

Distribute buffered control signals through separate resistive and capacitive branches.

`kit['loaded_control_lines'](c, drivers, fanout=2, resistance=60.0, load=2.0)`

`Isource_to_tap=(Vroot-Vtap)/R, Qload=C*(Vtap-VSS)`

Each driver feeds one root buffer. Each tap adds a 60 ohm resistor and a 2 fF capacitor by default. The bare branch time constant is 0.12 ps. Shared root loading couples the responses.

[control_lines](../blocks/datapath.py#L115-L125) · `internal_interconnect` · 298 MOSFETs · 68,000 ticks

`python3 -B -m ledger check loaded_control_lines`

### resistor

Connect two distinct nodes with a passive conductance.

`kit['resistor'](c, a, b, ohms)`

`Iab=(Va-Vb)/R, P=(Va-Vb)**2/R`

Supply a positive finite resistance in ohms. The solver adds equal and opposite currents to the two nodes. A direct ideal connection uses a shared node name.

[Circuit.resistor](../blocks/core.py#L105-L106) · `internal_interconnect` · 298 MOSFETs · 68,000 ticks

`python3 -B -m ledger check resistor`

### alu_feedback

Combine a temporary operand register, bypass path, four-bit adder and feedback accumulator.

`kit['alu_feedback'](c, data, load, store, writeback, bypass, clk, reset)`

`operand=mux(bypass,temp,data), total=acc+operand, result=total mod 16, carry=(total>=16)`

Return order is accumulator, temporary word, operand, result, carry. Store loads temp. With load high, writeback selects the sum over input data. The adder sees the old temp at capture unless bypass selects live data.

[alu_path](../blocks/datapath.py#L30-L36) · `accumulator_feedback` · 754 MOSFETs · 8,737 ticks

`python3 -B -m ledger check alu_feedback`

### alu_bypass

Feed an ALU directly from current data or from a previously stored operand.

`kit['alu_bypass'](c, temporary, data, bypass)`

`operand[i]=mux(bypass,temporary[i],data[i])`

Both words must have the same positive width. A high bypass selects current data. The temporary register keeps its stored value until its own write. This path is combinational.

[alu_bypass](../blocks/datapath.py#L27-L28) · `accumulator_feedback` · 754 MOSFETs · 8,737 ticks

`python3 -B -m ledger check alu_bypass`

## ID4

### id4_execute

Compute the next register words, flags, program address and memory controls for one eight-bit instruction.

`kit['id4_execute'](c, instruction, registers, memory_read, flags, pc)`

`opcode=instruction>>4, arg=instruction & 15, rd=arg>>2, rs=arg & 3, store=(opcode==12)`

Return order is next registers, ZCNV flags, next PC, taken, memory address arg, current R0 and store. LDI and LD write R0. Supply the memory read word externally and commit the resulting state on the appropriate edge.

[id4_execute](../ledger/logic.py#L38-L51) · `id4_execute` · 3146 MOSFETs · 19,000 ticks

`python3 -B -m ledger check id4_execute`

### id4_pc

Advance an eight-bit ID4 program counter or take a signed relative branch from its current address.

`kit['id4_pc'](c, pc, opcode, imm, flags)`

`taken=(op==15) | ((op==13)&Z) | ((op==14)&C), pc'=(pc+mux(taken,1,sign_extend_4(imm))) mod 256`

The four flag inputs are Z,C,N,V. The offset ranges from -8 through +7. A taken offset of zero holds the address. Return values are the new address and taken.

[id4_pc](../ledger/logic.py#L29-L35) · `id4_execute` · 3146 MOSFETs · 19,000 ticks

`python3 -B -m ledger check id4_pc`

### id4_alu

Decode a four-bit ID4 operation and compute a result, updated flags and a register write enable.

`kit['id4_alu'](c, opcode, a, b, imm, mem, flags)`

`write=(1<=op<=11), update_ZN=(1<=op<=8 or op==11), update_C=(op in {1,2,7,8}), update_V=(op in {1,2})`

Operation order from 1 through 11 is ADD, SUB, AND, OR, XOR, NOT, SHL, SHR, LDI, MOV, LD. Flag order is Z,C,N,V. For SUB, C=(a>=b). The output result is zero whenever write is low.

[id4_alu](../ledger/logic.py#L11-L26) · `id4_execute` · 3146 MOSFETs · 19,000 ticks

`python3 -B -m ledger check id4_alu`
