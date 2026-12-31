# Distant masked stores on a mixed-radix timer

The main blind campaign's primary mixed watches all hit early. This deliberate follow-up tests a different distribution with the frozen engine. It uses the published timer image. The queries share that image, three sets of watches and nine entry times. These are supplemental controls. The blind denominator remains unchanged.

Starting from reset, six instructions load three constants. At PC six, each return subtracts one from the ten-digit mixed-radix value, with immediate reload on a borrow. The radices in order from the units place are ten, ten, ten, six, ten, six, ten, ten, ten, ten. Write $d_i$ for the product of the first $i$ radices, so $d_0=1$. At header number $n$, digit $i$ holds $\lfloor -n/d_i\rfloor$ reduced modulo its radix. The minus sign is inside the floor.

The number of visits to digit $i$ during the first $n$ traversals is $\lceil n/d_i\rceil$, because traversal zero visits every digit and each digit revisits after exactly $d_i$ subtractions. A normal final digit consumes five instructions. Each borrow below the top contributes six instructions plus one return jump. Reloading the top adds one instruction. The elapsed clock at header $n$ therefore equals

$$
T(n)=6+5n+7\sum_{i=1}^{9}\left\lceil\frac{n}{d_i}\right\rceil
+\left\lceil\frac{n}{d_{10}}\right\rceil .
$$

The most significant digit starts at zero then takes the values nine, eight, seven and so on. For target $v$ equal to six, four or two, its three upper bits first match the target on the write of $v+1$. At every earlier instruction the top digit is either the initial zero or at least $v+2$. This eliminates every earlier store across all RAM addresses. The decisive write occurs in traversal $(8-v)d_9$, after nine six-instruction reloads followed by a load, subtraction, branch and store. Its clock is $T((8-v)d_9)+58$.

One watch accepts any store with the three target bits. A second watch also tests register, PC, flag, opcode and low-digit bits. Both fire together, with a third watch for the exact even value still quiet. The [oracle](mixed.py) derives the complete state by inverting the price with Python integers, then replaying the preceding traversal and the partial traversal in the independent Python model. It checks its formula across depths and samples a sequential trace of fifty thousand instructions. The cases include adjacent deadlines, shifted start times, maximum budgets and bounded resumption. See [recorded answers](results/mixed.jsonl).
