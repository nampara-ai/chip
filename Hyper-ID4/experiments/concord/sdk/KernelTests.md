# Fixed kernel tests

Run `node tests/kernel.js` from Concord after building the native worker. The [driver](../tests/kernel.js) uses a fixed deterministic sequence and imports the public compiler. It constructs both the physical network and a separate description of the coordinates used to make it. The reference keeps that description private.

## Construction

Sixteen graphs combine independent one-digit and two-digit affine machines, with sizes through sixteen physical digits. In each pair the first digit is the port and the second is private. The first row has an even port coefficient and an odd private coefficient. The lower left coefficient alternates parity. Even values give singular pair matrices modulo sixteen, since the determinant is then even. The change of coordinates itself remains invertible.

The generator mixes private digits by ordered elementary additions of odd multiples of other private digits. It shuffles physical positions across both port and private digits. The inverse undoes the permutation and reverses the additions by subtraction. To obtain the physical affine declaration it decodes a physical input, applies the separate block maps and encodes the answer. Its value at zero gives the bias. Its value at each unit vector minus the bias gives one matrix column. Every transformation in this construction is affine over the integers modulo sixteen, so these evaluations determine the entire declaration.

Each live port has its own incoming ADD, XOR or SET action. Source nodes can include the receiver. Source delays and selection divisors give an integral number of receiver steps per delivery interval. Wires are shuffled. A silent node has its own autonomous payload and a suppressed outgoing SET action. The seventeenth graph tests intervals above the safe integer range for JavaScript numbers. It combines two width-zero sources with delays near a billion and selection divisors near a billion, driving a five-digit receiver with a one-tick delay.

## Independent function table

Write D for the receiver delay, A for the source delay, d for the selector divisor, h for the phase and p for the entering source pulse count. Let u be the entering source age. Deliveries occur first at

$$
f=A(d-((p+h)\bmod d))-u
$$

and subsequently every B = Ad ticks. Each receiver clock returns to its entering phase after B ticks by construction. A single block has just one live incoming wire. Its next B ticks therefore induce the same function on every successive interval of length B, regardless of the other blocks. For a silent autonomous block the reference takes B = D and omits the delivery.

The reference enumerates all 16 or 256 local input states. For short intervals it constructs a transition table by walking tick boundaries and applying the row before any coincident delivery. For the enormous intervals it separately squares complete row tables to calculate the prefix and suffix around f. If the receiver starts at age v, the number of rows through t is the integer quotient of v+t by D. The first part includes all rows through f. The second part uses the difference of cumulative counts. The same procedure handles the partial interval at the deadline.

Given the full table L, the reference forms successive tables by replacing every image x with L(x), then repeating the construction on the new table. Thus successive tables are powers with exponents one, two, four and so on. An exact repeated table determines all subsequent squarings because table composition is deterministic. The driver stores distinct tables and the index of the first repeat. It applies the appropriate tables for set bits in the quotient of elapsed ticks by B, then applies the remainder table. These calculations use neither the kernel's exponent threshold nor its reduction modulus. Decoding and re-encoding use the generator's elementary transformations. Tick counts, ages, rounds, pulses, wire counts and the first watch time are computed independently. A pulse watch includes its whole simultaneous batch.

## Coverage and failure controls

Each of the 17 plans runs twice with changes to payloads, ages and large counter offsets. The same explicit law, reconstructed law and automatic session must answer all requests. The driver requires the kernel route on every one of those calls, verifies input preservation and compares full state and hit. Each start includes a split run from an intermediate snapshot. Unwatched large queries include the vicinity of one quintillion ticks and the greatest legal final time. Active and silent watches test early stopping and unshortened deadlines respectively. Native comparisons cover bounded requests. Separate order checks exercise every starting nibble for a row and SET that yield different answers upon reversal.

The negative cases cover port and private leakage, nonunit and dependent private coordinates, duplicate live writes, fractional schedules, control commands, multiple rows and incomplete charts. Each declined graph still owes a bounded automatic answer equal to native execution. Additional controls alter proof fields, check detached evidence, reject invalid states and watches, and test overflow before an otherwise early stop. These tests exercise the stated input families and the public API. The compiler's own proof check shares code with its builder.
