# Independent row schedules

[Trajectory](../web/trajectory.js) extends [Phase](../../residue/phase/README.md) to autonomous machines with distinct row delays, mixed emission flags, transient paths and multiple possible cycles. Each payload block follows its own source and receiver. Local calendar lengths determine eligibility. The law applies across changes to the entering controller, age, counters, payload, time and watch.

From the Invariant directory, the following example advances two machines to a distant deadline.

~~~js
const {compile}=require("./web/invariant.js");
const nodes=[
  {kind:"machine",width:0,rows:[
    {next:1,delay:2,emit:true,matrix:[]},
    {next:0,delay:3,emit:false,matrix:[]}
  ]},
  {kind:"machine",width:1,rows:[
    {next:1,delay:3,emit:false,matrix:[[1,3]]},
    {next:0,delay:4,emit:true,matrix:[[7,1]]}
  ]}
];
const wires=[{event:"pulse",from:0,to:1,every:3,phase:1,action:{op:"xor",digit:0,value:5}}];
const p=compile({nodes,wires}),law=p.trajectory();
if(law.accepted){
  const checked=p.verifyTrajectory(law.proof());
  const s=p.initial();
  s.parts[1].age=2;
  console.log(checked.advance(s,10n**90n));
}else console.log(law.reason);
~~~

The direct interface takes plain [Mosaic machine states](../../mosaic/sdk/Machine.md) and BigInt durations. It validates the state and optional watch with a zero-duration native call and checks the requested time sum against the 4096-bit limit before shortening a request. It returns a fresh complete state, first hit or null, and work marked `trajectory` with zero cuts, calls, clocks and skipped credit. A refusal carries a reason and a null proof. On success each proof export copies the normalized program, clocks, projections, induced maps, reconstruction matrices and local delivery bounds. Verification reconstructs the law and checks strict structural equality. It shares discovery code with the compiler.

## Separate payload coordinates

The compiler requires machines with autonomous successors. It declines cells and goto commands. Sources whose rows all suppress emission can be omitted from payload planning. Every other incoming wire needs a distinct digit. At each receiver the compiler first tries connected components of the union of the row matrices' undirected dependency graphs. It then has the [Spectrum basis solver](../../spectrum/web/basis.js) available for hidden linear coordinates. Direct cross-coefficients between ports, unresolved decompositions and active widths above three cause a refusal.

All equations below use arithmetic modulo sixteen. Write the row at control q as x ↦ A_q x + c_q. Block i has projection O_i, return matrix B_i and induced row z ↦ D_iq z + b_iq. The first row of O_i reads its port j_i. The algebra checker requires, for every receiver row and every live port,

    O_i A_q = D_iq O_i
    O_i c_q = b_iq
    O_i e_(j_k) = [i=k] e_0.

A port write changes x by its physical unit vector times an increment determined by the current digit. Consequently only the matching block changes, and its first coordinate undergoes exactly the declared ADD, XOR or SET. These identities propagate the projected values through every ordered batch, including self-deliveries.

Let R = I − Σ B_i O_i. The checker requires R e_(j_i) = 0 and R A_q = A_q R for all rows. Let u track the same initial payload and rows with all deliveries suppressed. At entry R(x−u) vanishes. A row multiplies that difference by A_q after projection and a write adds zero after projection. Hence R x = R u at every boundary, giving

    x = R u + Σ B_i z_i.

This includes independent coordinates with arbitrary affine drift. A zero residual gives direct reconstruction.

## Clocks, boundaries and prefixes

Each control has one successor. Following successors until a known path or a repeated control partitions the graph into cycles and paths entering cycles. The clock records the duration from the start of each transient row to cycle entry, plus the identifier of the eventual cycle. For an entering transient control subtract its age to obtain the remaining path time. An entering cycle control has remaining path time zero. The [Mosaic clock and affine evaluator](../../mosaic/web/machine.js) supplies pulse selection, counts and exact affine evolution over arbitrary intervals. See its [binary lifting and matrix proof](../../mosaic/sdk/Machine.md).

Let a wire have divisor d and selector phase h. With entering pulse counter P, put r = (P+h) mod d. The selected future ordinals are d−r + kd for k ≥ 0. For C emitted pulses through a stop the delivery total is floor((C+r)/d). The algorithm adds this number to the entering count. The first watched pulse selects the stop when its relative time is at most the request. Every row through that tick completes before the simultaneous writes. The outgoing pulse streams are independent of the payload, so the same clock calculation gives the full control state, ages and counter increments at the stop.

During a transient receiver row, count selected writes through the tick preceding its completion, batch their effect, apply the row, then apply any write on the completion tick. A deadline within a row uses the same split around its last tick. For n consecutive writes, ADD adds n times the value, XOR uses parity and SET uses the value for positive n. The loop crosses at most the receiver row count in intervals. If the source still has a transient path, select each remaining transient delivery and advance the receiver through that tick before applying the write. This stage uses at most the source row count in deliveries. A billion-tick initial delay can therefore be handled even with a delivery every tick.

## Local periodic word

Suppose both machines now occupy their cycles. Let the source have duration S with H emissions, and the receiver duration Q. A silent source cycle gives zero future deliveries. Otherwise define

    g = gcd(H,d)
    U = S (d/g)
    v = Q / gcd(Q,U)
    span = U v
    length = (H/g) v.

Exactly d/g source laps restore the selector residue and yield H/g selected pulses. Repeating that segment v times returns the receiver to the same control and age. These facts hold at every entering position in the cycles. The example above has S=5, H=1, Q=7, d=3, yielding seven deliveries over 105 ticks. All schedule and total arithmetic uses BigInts.

For each complete span, the same ordered sequence of affine row products and selected writes acts on the local digits. Each product includes the row at the ending tick. The final product covers the remaining rows through the end of the span. Evaluating a gap on zero recovers its affine bias. Subtracting that bias from each unit-vector image recovers the linear columns, since the gap contains autonomous affine rows. The compiler checks the order of the selected times and the receiver's return. A cache key includes the two controls, two ages and next selected pulse ordinal. These determine the entire word within this fixed block. A partial final span uses direct pulse selection and affine gap evaluation on the remaining deliveries. The counts, control and age calculations retain their original full duration.

For two one-row machines with a source delay a and receiver delay b dividing ad, each gap between deliveries contains exactly ad/b receiver rows. The dedicated path uses the first selected time f = (d−r)a − source age, hence floor((f + receiver age)/b) rows before the first write. It iterates the map consisting of ad/b rows followed by one write, once per remaining delivery, using [bounded affine powers](../../helix/web/fiber.js) for each row run. Any remaining rows follow the last delivery.

For either repeated map, encode the l digits as l nibbles. There are exactly N = 16^l possible codes. Store the first visit position of each code and the path of visited codes. At a repeat at i of the code at a, the path is periodic from a onward by determinism. For target n ≥ i the result is the code at position a + ((n−a) mod (i−a)). Visiting all N distinct codes forces the next code to repeat. The map's successor cache can be reused for a changed payload with an identical word. A changed map invalidates that cache. Singular matrices, nonlinear writes and resets all satisfy this argument.

## Capacity and checks

For each block discovery computes L, the maximum length across all source and receiver cycle pairs. A self-wire uses matching cycle identities. The inherited [allocation](../../residue/web/feedback.js) caps total L at 32,768. The work grant of 48,000,000 includes N(1+L) per block, cycle-pair inspection and algebra charges. The space grant of 4,000,000 includes 3N+32L per block plus basis charges. These are structural units. They do not measure bytes or CPU time. The path, first-position and successor arrays consume ten bytes per possible local code. Other costs include the declaration, clocks, machine jump tables, lazy affine products, word storage and BigInt arithmetic. Query cost can include a full local orbit of N map evaluations, each with L deliveries and a final gap. A refusal can result from a cycle pair that the caller's current entry never reaches.

Run `node tests/trajectory.js` for deterministic literal and native comparisons, distant whole-network cycle checks, hidden projections, free coordinates, transient paths, ordered boundaries, detached proof and mutation checks, malformed requests and refusal controls. The distant reference detects repeated whole-network states including the selector residues and scales the observed counter differences. These tests complement the algebra checks and share the JavaScript runtime.
