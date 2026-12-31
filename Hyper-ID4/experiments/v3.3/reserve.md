# Second held-out set

Run `python3 -B reserve.py Hyper-ID4` against the SDK reference interpreter. SHA-256 values below cover unpadded images. The harness checks the application rules, return times and boundary cases. Independently compare complete machine states at the stops used for native timing.

## timer

A ten-digit countdown timer stores HHHH:MM:SS.cc in RAM digits 9 through 0. Every tick decrements the display by one centisecond. A borrow restores the tens of seconds and tens of minutes to 5 and other exhausted digits to 9. The timer wraps from zero to 9999:59:59.99. Six setup cycles precede the first tick at PC 6.

The display period P is 3,600,000,000 ticks. The shortest tick costs five instructions. Each borrow into the next digit adds seven. A full wrap requires one further instruction. Let U(i) equal the product of the lowest i radices. Over a complete orbit, P/U(i) ticks borrow into digit i. Hence the recurring period is 5P + 7 times the sum of P/U(i) for i from 1 to 9, plus one, giving **20,801,897,771 guest cycles**. The first tick clears the effect of setup on scratch state. The check runs 4,096 consecutive ticks and 33 seeded cases across all eleven path lengths.

84 bytes. SHA-256 `b9e919c28b1b4aa8d6832123bb63053c95bf150e56c3bab78c66d3f2da752db6`.

## slew

A four-bit actuator tracks a setpoint with a limit of one step per update. The input sweeps through an accelerating ramp modulo 16. R0 holds the setpoint, R1 its increment, R2 the output and R3 one. The subtract instruction supplies equality and unsigned comparison. The output holds, rises or falls. Four startup cycles precede the first update at PC 4.

The full header state enters a repeating orbit after seven updates. Each orbit comprises two holds at seven cycles, fifteen rises at eight and fifteen falls at nine. The period is **269 guest cycles** over 32 updates. This short control needs strict no-skip accounting.

17 bytes. SHA-256 `aced16b3394a65cb5393c17fb316639583589bd26b5a64d8004c68510372b130`.
