# Concord scheduling results

INTEL(R) XEON(R) PLATINUM 8573C, CPU 3, Node v24.24.0, Linux 6.18.64, g++ (Debian 14.2.0-19) 14.2.0, `OMP_NUM_THREADS=1`. The [protocol](../sdk/Timing.md) defines the two primary comparisons and the route codes.

Each ratio divides reference time by candidate time using six-round medians per history. Values above one favor the candidate. Paid includes plan creation, session setup and four queries per history. Steady measures single queries on a retained session. Shared covers pair, hidden, singular and linked. All adds memory. History IDs equal four times the zero-based graph index plus 0 for short, 1 for long, 2 for changed or 3 for steady.

Process one supplies each primary result. Processes two and three repeat the same inputs. Both draws use the same families. Related histories share program parameters.

| Run | Historical wins | Fresh Phase / Concord | Fresh wins | Fresh losses | Fresh ties |
| --- | --- | --- | --- | --- | --- |
| 1 | 23/24 | 4.3227 | 47/48 | 1 | 0 |
| 2 | 24/24 | 4.4947 | 47/48 | 1 | 0 |
| 3 | 24/24 | 5.0740 | 48/48 | 0 | 0 |

## Historical recovery

The primary historical count is Concord’s strict wins on the 24 original losses in process one. Both methods use the same Phase rerun in each process. Selection on earlier losses can amplify apparent improvements. The complement contains the other 24 shared histories.

The original loss IDs are 0, 1, 2, 5, 6, 8, 10, 12, 13, 14, 17, 18, 22, 25, 26, 30, 33, 37, 38, 40, 41, 42, 44, 46.

| Run | Cohort | Method | Phase / method | Wins | Losses | Ties | Loss IDs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Original losses | Invariant | 0.7653 | 8 | 16 | 0 | 0, 1, 5, 6, 8, 12, 13, 17, 18, 22, 25, 26, 33, 37, 40, 42 |
| 1 | Original losses | Concord | 3.4843 | 23 | 1 | 0 | 26 |
| 1 | Complement | Invariant | 1.8540 | 16 | 8 | 0 | 4, 9, 20, 21, 28, 29, 36, 45 |
| 1 | Complement | Concord | 4.8308 | 24 | 0 | 0 | none |
| 2 | Original losses | Invariant | 0.8721 | 9 | 15 | 0 | 0, 5, 8, 10, 12, 13, 14, 17, 18, 22, 26, 30, 33, 44, 46 |
| 2 | Original losses | Concord | 3.8513 | 24 | 0 | 0 | none |
| 2 | Complement | Invariant | 1.6718 | 17 | 7 | 0 | 9, 20, 21, 24, 29, 34, 45 |
| 2 | Complement | Concord | 5.0759 | 24 | 0 | 0 | none |
| 3 | Original losses | Invariant | 0.7422 | 5 | 19 | 0 | 0, 5, 6, 12, 13, 14, 17, 18, 22, 25, 26, 30, 33, 37, 40, 41, 42, 44, 46 |
| 3 | Original losses | Concord | 3.4831 | 24 | 0 | 0 | none |
| 3 | Complement | Invariant | 1.8680 | 18 | 6 | 0 | 9, 20, 21, 24, 28, 45 |
| 3 | Complement | Concord | 4.8959 | 23 | 1 | 0 | 48 |

A conversion requires an Invariant loss and a Concord win against Phase in the same process. The denominator counts Invariant losses in that rerun. Reversals require an Invariant win and a Concord loss. Both comparisons use strict inequalities.

| Run | Cohort | Converted | Conversion IDs | Reversal IDs |
| --- | --- | --- | --- | --- |
| 1 | Original losses | 15 of 16 | 0, 1, 5, 6, 8, 12, 13, 17, 18, 22, 25, 33, 37, 40, 42 | none |
| 1 | Complement | 8 of 8 | 4, 9, 20, 21, 28, 29, 36, 45 | none |
| 2 | Original losses | 15 of 15 | 0, 5, 8, 10, 12, 13, 14, 17, 18, 22, 26, 30, 33, 44, 46 | none |
| 2 | Complement | 7 of 7 | 9, 20, 21, 24, 29, 34, 45 | none |
| 3 | Original losses | 19 of 19 | 0, 5, 6, 12, 13, 14, 17, 18, 22, 25, 26, 30, 33, 37, 40, 41, 42, 44, 46 | none |
| 3 | Complement | 6 of 6 | 9, 20, 21, 24, 28, 45 | 48 |

## Historical draw

Seed `e29a3f60244e1db2c0b2d52bbfb22f54`. Each score gives the geometric mean ratio followed by Concord wins, losses and ties in that order.

| Run | Panel | Block | Phase | Invariant | Native |
| --- | --- | --- | --- | --- | --- |
| 1 | shared | paid | 4.1026× (47/1/0) | 3.4443× (43/5/0) | 12.1744× (48/0/0) |
| 1 | shared | short | 4.1906× (16/0/0) | 3.7062× (16/0/0) | 4.0506× (16/0/0) |
| 1 | shared | long | 4.4541× (16/0/0) | 4.0362× (14/2/0) | 24.8120× (16/0/0) |
| 1 | shared | changed | 3.6996× (15/1/0) | 2.7316× (13/3/0) | 17.9543× (16/0/0) |
| 1 | shared | steady | 3.7058× (14/2/0) | 1.6402× (13/3/0) | 45.3428× (16/0/0) |
| 1 | all | paid | 4.0683× (59/1/0) | 3.6481× (55/5/0) | 14.2466× (60/0/0) |
| 1 | all | short | 4.2000× (20/0/0) | 3.6793× (20/0/0) | 4.5647× (20/0/0) |
| 1 | all | long | 4.2628× (20/0/0) | 3.8612× (18/2/0) | 28.4529× (20/0/0) |
| 1 | all | changed | 3.7609× (19/1/0) | 3.4174× (17/3/0) | 22.2638× (20/0/0) |
| 1 | all | steady | 3.1472× (18/2/0) | 1.7077× (17/3/0) | 53.4787× (20/0/0) |
| 1 | pair | paid | 2.3306× (12/0/0) | 3.2202× (11/1/0) | 15.2695× (12/0/0) |
| 1 | pair | short | 3.1193× (4/0/0) | 4.9555× (4/0/0) | 4.2517× (4/0/0) |
| 1 | pair | long | 2.2318× (4/0/0) | 3.6909× (4/0/0) | 35.1903× (4/0/0) |
| 1 | pair | changed | 1.8184× (4/0/0) | 1.8257× (3/1/0) | 23.7949× (4/0/0) |
| 1 | pair | steady | 1.1711× (2/2/0) | 1.0927× (3/1/0) | 35.0420× (4/0/0) |
| 1 | hidden | paid | 4.4075× (11/1/0) | 5.1093× (12/0/0) | 14.5066× (12/0/0) |
| 1 | hidden | short | 4.0573× (4/0/0) | 3.5561× (4/0/0) | 2.6831× (4/0/0) |
| 1 | hidden | long | 5.8230× (4/0/0) | 8.1068× (4/0/0) | 43.6735× (4/0/0) |
| 1 | hidden | changed | 3.6240× (3/1/0) | 4.6267× (4/0/0) | 26.0528× (4/0/0) |
| 1 | hidden | steady | 4.9629× (4/0/0) | 2.8364× (4/0/0) | 99.2202× (4/0/0) |
| 1 | singular | paid | 7.0397× (12/0/0) | 7.9878× (12/0/0) | 29.2822× (12/0/0) |
| 1 | singular | short | 8.7793× (4/0/0) | 7.3108× (4/0/0) | 9.4982× (4/0/0) |
| 1 | singular | long | 5.4602× (4/0/0) | 9.2112× (4/0/0) | 55.9240× (4/0/0) |
| 1 | singular | changed | 7.2776× (4/0/0) | 7.5682× (4/0/0) | 47.2685× (4/0/0) |
| 1 | singular | steady | 3.9547× (4/0/0) | 2.3986× (4/0/0) | 154.9698× (4/0/0) |
| 1 | linked | paid | 3.9179× (12/0/0) | 1.0709× (8/4/0) | 3.3869× (12/0/0) |
| 1 | linked | short | 2.7755× (4/0/0) | 1.4645× (4/0/0) | 2.4845× (4/0/0) |
| 1 | linked | long | 5.5467× (4/0/0) | 0.9629× (2/2/0) | 4.4097× (4/0/0) |
| 1 | linked | changed | 3.9064× (4/0/0) | 0.8709× (2/2/0) | 3.5462× (4/0/0) |
| 1 | linked | steady | 8.2048× (4/0/0) | 0.9735× (2/2/0) | 7.8451× (4/0/0) |
| 1 | memory | paid | 3.9339× (12/0/0) | 4.5908× (12/0/0) | 26.7156× (12/0/0) |
| 1 | memory | short | 4.2379× (4/0/0) | 3.5741× (4/0/0) | 7.3619× (4/0/0) |
| 1 | memory | long | 3.5765× (4/0/0) | 3.2337× (4/0/0) | 49.2017× (4/0/0) |
| 1 | memory | changed | 4.0165× (4/0/0) | 8.3717× (4/0/0) | 52.6412× (4/0/0) |
| 1 | memory | steady | 1.6372× (4/0/0) | 2.0067× (4/0/0) | 103.4827× (4/0/0) |
| 2 | shared | paid | 4.4214× (48/0/0) | 3.6617× (46/2/0) | 12.6645× (47/1/0) |
| 2 | shared | short | 4.0796× (16/0/0) | 3.5677× (16/0/0) | 4.3105× (15/1/0) |
| 2 | shared | long | 5.2409× (16/0/0) | 4.0324× (16/0/0) | 24.6592× (16/0/0) |
| 2 | shared | changed | 4.0426× (16/0/0) | 3.4126× (14/2/0) | 19.1097× (16/0/0) |
| 2 | shared | steady | 3.2207× (14/2/0) | 1.7885× (14/2/0) | 42.9963× (16/0/0) |
| 2 | all | paid | 4.4673× (60/0/0) | 3.9380× (58/2/0) | 14.7543× (59/1/0) |
| 2 | all | short | 4.2692× (20/0/0) | 3.5660× (20/0/0) | 4.7270× (19/1/0) |
| 2 | all | long | 4.8772× (20/0/0) | 4.0533× (20/0/0) | 28.7177× (20/0/0) |
| 2 | all | changed | 4.2817× (20/0/0) | 4.2250× (18/2/0) | 23.6602× (20/0/0) |
| 2 | all | steady | 2.9059× (18/2/0) | 1.8873× (18/2/0) | 52.7264× (20/0/0) |
| 2 | pair | paid | 2.6404× (12/0/0) | 3.2703× (12/0/0) | 17.4750× (12/0/0) |
| 2 | pair | short | 2.6964× (4/0/0) | 3.0520× (4/0/0) | 5.6170× (4/0/0) |
| 2 | pair | long | 2.0932× (4/0/0) | 3.5163× (4/0/0) | 27.9893× (4/0/0) |
| 2 | pair | changed | 3.2614× (4/0/0) | 3.2592× (4/0/0) | 33.9432× (4/0/0) |
| 2 | pair | steady | 1.0390× (2/2/0) | 1.6301× (4/0/0) | 39.8499× (4/0/0) |
| 2 | hidden | paid | 4.4095× (12/0/0) | 5.7448× (12/0/0) | 14.4010× (11/1/0) |
| 2 | hidden | short | 5.0101× (4/0/0) | 5.6082× (4/0/0) | 3.9208× (3/1/0) |
| 2 | hidden | long | 6.0349× (4/0/0) | 6.3223× (4/0/0) | 37.6527× (4/0/0) |
| 2 | hidden | changed | 2.8357× (4/0/0) | 5.3474× (4/0/0) | 20.2305× (4/0/0) |
| 2 | hidden | steady | 2.9466× (4/0/0) | 2.5592× (4/0/0) | 71.6257× (4/0/0) |
| 2 | singular | paid | 7.4933× (12/0/0) | 7.2379× (12/0/0) | 26.8973× (12/0/0) |
| 2 | singular | short | 8.8581× (4/0/0) | 6.7436× (4/0/0) | 7.7257× (4/0/0) |
| 2 | singular | long | 8.4292× (4/0/0) | 7.9913× (4/0/0) | 59.6343× (4/0/0) |
| 2 | singular | changed | 5.6349× (4/0/0) | 7.0361× (4/0/0) | 42.2367× (4/0/0) |
| 2 | singular | steady | 4.0157× (4/0/0) | 2.5095× (4/0/0) | 131.2382× (4/0/0) |
| 2 | linked | paid | 4.3805× (12/0/0) | 1.3220× (10/2/0) | 3.8004× (12/0/0) |
| 2 | linked | short | 2.3148× (4/0/0) | 1.4036× (4/0/0) | 2.0290× (4/0/0) |
| 2 | linked | long | 7.0854× (4/0/0) | 1.4883× (4/0/0) | 5.8834× (4/0/0) |
| 2 | linked | changed | 5.1250× (4/0/0) | 1.1060× (2/2/0) | 4.5980× (4/0/0) |
| 2 | linked | steady | 8.7519× (4/0/0) | 0.9774× (2/2/0) | 9.1236× (4/0/0) |
| 2 | memory | paid | 4.6555× (12/0/0) | 5.2680× (12/0/0) | 27.1798× (12/0/0) |
| 2 | memory | short | 5.1198× (4/0/0) | 3.5591× (4/0/0) | 6.8366× (4/0/0) |
| 2 | memory | long | 3.6579× (4/0/0) | 4.1381× (4/0/0) | 52.8236× (4/0/0) |
| 2 | memory | changed | 5.3878× (4/0/0) | 9.9263× (4/0/0) | 55.5996× (4/0/0) |
| 2 | memory | steady | 1.9259× (4/0/0) | 2.3398× (4/0/0) | 119.2387× (4/0/0) |
| 3 | shared | paid | 4.1295× (47/1/0) | 3.5070× (41/7/0) | 11.8370× (47/1/0) |
| 3 | shared | short | 3.6282× (15/1/0) | 3.4243× (14/2/0) | 3.6716× (15/1/0) |
| 3 | shared | long | 5.0972× (16/0/0) | 3.9251× (13/3/0) | 24.8235× (16/0/0) |
| 3 | shared | changed | 3.8078× (16/0/0) | 3.2093× (14/2/0) | 18.1972× (16/0/0) |
| 3 | shared | steady | 3.3334× (14/2/0) | 1.8084× (15/1/0) | 44.2199× (16/0/0) |
| 3 | all | paid | 4.2859× (59/1/0) | 3.8354× (53/7/0) | 14.3182× (59/1/0) |
| 3 | all | short | 3.8288× (19/1/0) | 3.7648× (18/2/0) | 4.3487× (19/1/0) |
| 3 | all | long | 5.0434× (20/0/0) | 4.0271× (17/3/0) | 29.0203× (20/0/0) |
| 3 | all | changed | 4.0770× (20/0/0) | 3.7212× (18/2/0) | 23.2596× (20/0/0) |
| 3 | all | steady | 2.9979× (18/2/0) | 1.9835× (19/1/0) | 54.8677× (20/0/0) |
| 3 | pair | paid | 2.5917× (12/0/0) | 2.8784× (10/2/0) | 13.8912× (12/0/0) |
| 3 | pair | short | 2.9645× (4/0/0) | 4.3098× (4/0/0) | 4.9694× (4/0/0) |
| 3 | pair | long | 3.5718× (4/0/0) | 4.1510× (4/0/0) | 34.9910× (4/0/0) |
| 3 | pair | changed | 1.6441× (4/0/0) | 1.3330× (2/2/0) | 15.4154× (4/0/0) |
| 3 | pair | steady | 0.9628× (2/2/0) | 1.3939× (4/0/0) | 38.0335× (4/0/0) |
| 3 | hidden | paid | 4.1355× (12/0/0) | 5.7000× (12/0/0) | 16.3213× (12/0/0) |
| 3 | hidden | short | 4.5466× (4/0/0) | 4.2058× (4/0/0) | 4.4213× (4/0/0) |
| 3 | hidden | long | 4.6513× (4/0/0) | 6.7881× (4/0/0) | 35.3900× (4/0/0) |
| 3 | hidden | changed | 3.3445× (4/0/0) | 6.4868× (4/0/0) | 27.7865× (4/0/0) |
| 3 | hidden | steady | 3.6956× (4/0/0) | 3.0826× (4/0/0) | 86.9611× (4/0/0) |
| 3 | singular | paid | 6.7358× (12/0/0) | 8.4846× (12/0/0) | 27.6204× (12/0/0) |
| 3 | singular | short | 7.3126× (4/0/0) | 7.9126× (4/0/0) | 7.0770× (4/0/0) |
| 3 | singular | long | 6.4433× (4/0/0) | 9.1738× (4/0/0) | 60.6446× (4/0/0) |
| 3 | singular | changed | 6.4861× (4/0/0) | 8.4145× (4/0/0) | 49.0962× (4/0/0) |
| 3 | singular | steady | 3.9829× (4/0/0) | 2.2821× (4/0/0) | 128.1610× (4/0/0) |
| 3 | linked | paid | 4.0280× (11/1/0) | 1.0867× (7/5/0) | 3.1350× (11/1/0) |
| 3 | linked | short | 1.7581× (3/1/0) | 0.9586× (2/2/0) | 1.1688× (3/1/0) |
| 3 | linked | long | 6.3061× (4/0/0) | 0.9182× (1/3/0) | 5.0562× (4/0/0) |
| 3 | linked | changed | 5.8947× (4/0/0) | 1.4579× (4/0/0) | 5.2141× (4/0/0) |
| 3 | linked | steady | 8.7128× (4/0/0) | 1.0906× (3/1/0) | 9.0204× (4/0/0) |
| 3 | memory | paid | 4.9729× (12/0/0) | 5.4862× (12/0/0) | 30.6528× (12/0/0) |
| 3 | memory | short | 4.7485× (4/0/0) | 5.5007× (4/0/0) | 8.5576× (4/0/0) |
| 3 | memory | long | 4.8337× (4/0/0) | 4.4625× (4/0/0) | 54.2074× (4/0/0) |
| 3 | memory | changed | 5.3579× (4/0/0) | 6.7269× (4/0/0) | 62.0866× (4/0/0) |
| 3 | memory | steady | 1.9610× (4/0/0) | 2.8706× (4/0/0) | 130.0506× (4/0/0) |

### Loss and tie IDs across all five families

| Run | Block | Reference | Loss IDs | Tie IDs |
| --- | --- | --- | --- | --- |
| 1 | paid | Phase | 26 | none |
| 1 | paid | Invariant | 10, 49, 50, 53, 54 | none |
| 1 | paid | Native | none | none |
| 1 | steady | Phase | 11, 15 | none |
| 1 | steady | Invariant | 11, 51, 55 | none |
| 1 | steady | Native | none | none |
| 2 | paid | Phase | none | none |
| 2 | paid | Invariant | 54, 62 | none |
| 2 | paid | Native | 16 | none |
| 2 | steady | Phase | 11, 15 | none |
| 2 | steady | Invariant | 59, 63 | none |
| 2 | steady | Native | none | none |
| 3 | paid | Phase | 48 | none |
| 3 | paid | Invariant | 2, 10, 48, 49, 53, 60, 61 | none |
| 3 | paid | Native | 48 | none |
| 3 | steady | Phase | 11, 15 | none |
| 3 | steady | Invariant | 51 | none |
| 3 | steady | Native | none | none |

### Concord routes

Each paid history contributes four routes from its repeated trace. Each steady session contributes six routes. All three processes agree on the traces.

| Family | Block | Route counts |
| --- | --- | --- |
| pair | paid | D 48 |
| pair | steady | D 24 |
| hidden | paid | K 48 |
| hidden | steady | K 24 |
| singular | paid | K 48 |
| singular | steady | K 24 |
| linked | paid | S 48 |
| linked | steady | S 24 |
| memory | paid | W 48 |
| memory | steady | W 24 |

## Fresh draw

Seed `aa89d5ba288b1c631ad37e9632fc1c54`. Each score gives the geometric mean ratio followed by Concord wins, losses and ties in that order.

| Run | Panel | Block | Phase | Invariant | Native |
| --- | --- | --- | --- | --- | --- |
| 1 | shared | paid | 4.3227× (47/1/0) | 3.4752× (44/4/0) | 10.4299× (47/1/0) |
| 1 | shared | short | 3.6949× (16/0/0) | 2.8719× (15/1/0) | 3.1900× (15/1/0) |
| 1 | shared | long | 4.8247× (16/0/0) | 4.3951× (16/0/0) | 18.6923× (16/0/0) |
| 1 | shared | changed | 4.5310× (15/1/0) | 3.3249× (13/3/0) | 19.0275× (16/0/0) |
| 1 | shared | steady | 3.6316× (16/0/0) | 1.7420× (13/3/0) | 44.8992× (16/0/0) |
| 1 | all | paid | 4.5150× (59/1/0) | 3.7974× (56/4/0) | 12.1750× (59/1/0) |
| 1 | all | short | 3.9707× (20/0/0) | 3.1111× (19/1/0) | 3.5765× (19/1/0) |
| 1 | all | long | 4.6961× (20/0/0) | 4.3928× (20/0/0) | 22.0653× (20/0/0) |
| 1 | all | changed | 4.9358× (19/1/0) | 4.0069× (17/3/0) | 22.8685× (20/0/0) |
| 1 | all | steady | 3.2716× (20/0/0) | 1.9293× (17/3/0) | 54.4540× (20/0/0) |
| 1 | pair | paid | 3.4571× (11/1/0) | 3.8382× (12/0/0) | 12.6251× (12/0/0) |
| 1 | pair | short | 4.0680× (4/0/0) | 4.0519× (4/0/0) | 3.4577× (4/0/0) |
| 1 | pair | long | 3.9953× (4/0/0) | 5.6267× (4/0/0) | 25.6803× (4/0/0) |
| 1 | pair | changed | 2.5423× (3/1/0) | 2.4801× (4/0/0) | 22.6631× (4/0/0) |
| 1 | pair | steady | 1.9511× (4/0/0) | 1.8473× (3/1/0) | 53.3594× (4/0/0) |
| 1 | hidden | paid | 5.3276× (12/0/0) | 5.4605× (12/0/0) | 15.1210× (11/1/0) |
| 1 | hidden | short | 4.4300× (4/0/0) | 3.4052× (4/0/0) | 3.1254× (3/1/0) |
| 1 | hidden | long | 4.6611× (4/0/0) | 6.2969× (4/0/0) | 31.0287× (4/0/0) |
| 1 | hidden | changed | 7.3233× (4/0/0) | 7.5929× (4/0/0) | 35.6514× (4/0/0) |
| 1 | hidden | steady | 2.8563× (4/0/0) | 2.1511× (4/0/0) | 69.7233× (4/0/0) |
| 1 | singular | paid | 5.2862× (12/0/0) | 6.2890× (12/0/0) | 18.9859× (12/0/0) |
| 1 | singular | short | 4.6205× (4/0/0) | 4.1923× (4/0/0) | 4.4008× (4/0/0) |
| 1 | singular | long | 6.6749× (4/0/0) | 8.2752× (4/0/0) | 39.8241× (4/0/0) |
| 1 | singular | changed | 4.7896× (4/0/0) | 7.1699× (4/0/0) | 39.0493× (4/0/0) |
| 1 | singular | steady | 3.7728× (4/0/0) | 2.3528× (4/0/0) | 112.1628× (4/0/0) |
| 1 | linked | paid | 3.5862× (12/0/0) | 1.1065× (8/4/0) | 3.2649× (12/0/0) |
| 1 | linked | short | 2.2385× (4/0/0) | 1.1760× (3/1/0) | 2.1774× (4/0/0) |
| 1 | linked | long | 4.3593× (4/0/0) | 1.2727× (4/0/0) | 3.8472× (4/0/0) |
| 1 | linked | changed | 4.7264× (4/0/0) | 0.9052× (1/3/0) | 4.1545× (4/0/0) |
| 1 | linked | steady | 8.2730× (4/0/0) | 0.9849× (2/2/0) | 9.7390× (4/0/0) |
| 1 | memory | paid | 5.3734× (12/0/0) | 5.4141× (12/0/0) | 22.6059× (12/0/0) |
| 1 | memory | short | 5.2956× (4/0/0) | 4.2844× (4/0/0) | 5.6508× (4/0/0) |
| 1 | memory | long | 4.2151× (4/0/0) | 4.3834× (4/0/0) | 42.8441× (4/0/0) |
| 1 | memory | changed | 6.9505× (4/0/0) | 8.4507× (4/0/0) | 47.7155× (4/0/0) |
| 1 | memory | steady | 2.1546× (4/0/0) | 2.9027× (4/0/0) | 117.8133× (4/0/0) |
| 2 | shared | paid | 4.4947× (47/1/0) | 3.2944× (42/6/0) | 10.8875× (47/1/0) |
| 2 | shared | short | 4.1085× (16/0/0) | 3.1836× (15/1/0) | 3.9222× (15/1/0) |
| 2 | shared | long | 4.7118× (15/1/0) | 3.4165× (12/4/0) | 17.6759× (16/0/0) |
| 2 | shared | changed | 4.6905× (16/0/0) | 3.2873× (15/1/0) | 18.6154× (16/0/0) |
| 2 | shared | steady | 3.7249× (16/0/0) | 1.6695× (14/2/0) | 40.8368× (16/0/0) |
| 2 | all | paid | 4.5227× (59/1/0) | 3.7220× (54/6/0) | 12.6420× (59/1/0) |
| 2 | all | short | 4.0903× (20/0/0) | 3.4617× (19/1/0) | 4.2268× (19/1/0) |
| 2 | all | long | 4.6293× (19/1/0) | 3.7541× (16/4/0) | 20.9217× (20/0/0) |
| 2 | all | changed | 4.8857× (20/0/0) | 3.9675× (19/1/0) | 22.8479× (20/0/0) |
| 2 | all | steady | 3.2378× (20/0/0) | 1.8218× (18/2/0) | 49.3675× (20/0/0) |
| 2 | pair | paid | 3.8694× (11/1/0) | 3.8341× (11/1/0) | 13.4698× (12/0/0) |
| 2 | pair | short | 3.8896× (4/0/0) | 3.4358× (4/0/0) | 4.3269× (4/0/0) |
| 2 | pair | long | 2.4002× (3/1/0) | 2.6346× (3/1/0) | 15.7033× (4/0/0) |
| 2 | pair | changed | 6.2053× (4/0/0) | 6.2265× (4/0/0) | 35.9676× (4/0/0) |
| 2 | pair | steady | 2.7231× (4/0/0) | 1.7770× (3/1/0) | 48.2975× (4/0/0) |
| 2 | hidden | paid | 5.2281× (12/0/0) | 4.6631× (12/0/0) | 13.9577× (11/1/0) |
| 2 | hidden | short | 4.3515× (4/0/0) | 4.8147× (4/0/0) | 4.1188× (3/1/0) |
| 2 | hidden | long | 8.4911× (4/0/0) | 7.1072× (4/0/0) | 34.6966× (4/0/0) |
| 2 | hidden | changed | 3.8674× (4/0/0) | 2.9631× (4/0/0) | 19.0279× (4/0/0) |
| 2 | hidden | steady | 2.4235× (4/0/0) | 2.0250× (4/0/0) | 64.1885× (4/0/0) |
| 2 | singular | paid | 4.8753× (12/0/0) | 5.7463× (11/1/0) | 19.8266× (12/0/0) |
| 2 | singular | short | 5.5269× (4/0/0) | 4.5515× (3/1/0) | 5.1757× (4/0/0) |
| 2 | singular | long | 5.4744× (4/0/0) | 8.5540× (4/0/0) | 47.4268× (4/0/0) |
| 2 | singular | changed | 3.8299× (4/0/0) | 4.8734× (4/0/0) | 31.7506× (4/0/0) |
| 2 | singular | steady | 3.0615× (4/0/0) | 2.1607× (4/0/0) | 100.3392× (4/0/0) |
| 2 | linked | paid | 4.1383× (12/0/0) | 1.1465× (8/4/0) | 3.7696× (12/0/0) |
| 2 | linked | short | 3.0460× (4/0/0) | 1.3643× (4/0/0) | 2.5658× (4/0/0) |
| 2 | linked | long | 4.4179× (4/0/0) | 0.8506× (1/3/0) | 3.7776× (4/0/0) |
| 2 | linked | changed | 5.2665× (4/0/0) | 1.2988× (3/1/0) | 5.5263× (4/0/0) |
| 2 | linked | steady | 9.5281× (4/0/0) | 0.9992× (3/1/0) | 8.9403× (4/0/0) |
| 2 | memory | paid | 4.6365× (12/0/0) | 6.0639× (12/0/0) | 22.9811× (12/0/0) |
| 2 | memory | short | 4.0180× (4/0/0) | 4.8397× (4/0/0) | 5.7004× (4/0/0) |
| 2 | memory | long | 4.3134× (4/0/0) | 5.4726× (4/0/0) | 41.0645× (4/0/0) |
| 2 | memory | changed | 5.7509× (4/0/0) | 8.4187× (4/0/0) | 51.8491× (4/0/0) |
| 2 | memory | steady | 1.8485× (4/0/0) | 2.5827× (4/0/0) | 105.4383× (4/0/0) |
| 3 | shared | paid | 5.0740× (48/0/0) | 3.5391× (46/2/0) | 11.8681× (47/1/0) |
| 3 | shared | short | 4.6134× (16/0/0) | 3.1297× (16/0/0) | 3.6087× (15/1/0) |
| 3 | shared | long | 6.0293× (16/0/0) | 4.1387× (16/0/0) | 22.1108× (16/0/0) |
| 3 | shared | changed | 4.6963× (16/0/0) | 3.4221× (14/2/0) | 20.9504× (16/0/0) |
| 3 | shared | steady | 4.0532× (16/0/0) | 1.9057× (16/0/0) | 43.4254× (16/0/0) |
| 3 | all | paid | 5.0479× (60/0/0) | 3.7682× (58/2/0) | 13.6062× (59/1/0) |
| 3 | all | short | 5.1206× (20/0/0) | 3.2961× (20/0/0) | 4.1338× (19/1/0) |
| 3 | all | long | 5.3170× (20/0/0) | 3.9953× (20/0/0) | 24.2215× (20/0/0) |
| 3 | all | changed | 4.7243× (20/0/0) | 4.0630× (18/2/0) | 25.1570× (20/0/0) |
| 3 | all | steady | 3.6263× (20/0/0) | 2.1166× (20/0/0) | 54.1704× (20/0/0) |
| 3 | pair | paid | 3.7293× (12/0/0) | 4.1362× (12/0/0) | 15.9232× (12/0/0) |
| 3 | pair | short | 4.7046× (4/0/0) | 4.5809× (4/0/0) | 4.6411× (4/0/0) |
| 3 | pair | long | 3.6172× (4/0/0) | 4.5033× (4/0/0) | 29.7432× (4/0/0) |
| 3 | pair | changed | 3.0479× (4/0/0) | 3.4302× (4/0/0) | 29.2469× (4/0/0) |
| 3 | pair | steady | 2.7842× (4/0/0) | 2.3850× (4/0/0) | 50.1096× (4/0/0) |
| 3 | hidden | paid | 4.1358× (12/0/0) | 3.8671× (12/0/0) | 11.9229× (11/1/0) |
| 3 | hidden | short | 3.7704× (4/0/0) | 2.6681× (4/0/0) | 2.2991× (3/1/0) |
| 3 | hidden | long | 4.6412× (4/0/0) | 4.4401× (4/0/0) | 30.9596× (4/0/0) |
| 3 | hidden | changed | 4.0426× (4/0/0) | 4.8818× (4/0/0) | 23.8120× (4/0/0) |
| 3 | hidden | steady | 2.9913× (4/0/0) | 2.0115× (4/0/0) | 71.5907× (4/0/0) |
| 3 | singular | paid | 8.5817× (12/0/0) | 8.1421× (12/0/0) | 24.7241× (12/0/0) |
| 3 | singular | short | 8.9552× (4/0/0) | 6.3056× (4/0/0) | 6.9477× (4/0/0) |
| 3 | singular | long | 11.4753× (4/0/0) | 11.7874× (4/0/0) | 47.4494× (4/0/0) |
| 3 | singular | changed | 6.1501× (4/0/0) | 7.2621× (4/0/0) | 45.8446× (4/0/0) |
| 3 | singular | steady | 3.5872× (4/0/0) | 2.2818× (4/0/0) | 115.7381× (4/0/0) |
| 3 | linked | paid | 5.0076× (12/0/0) | 1.2046× (10/2/0) | 4.2266× (12/0/0) |
| 3 | linked | short | 2.8517× (4/0/0) | 1.2449× (4/0/0) | 2.2875× (4/0/0) |
| 3 | linked | long | 6.8594× (4/0/0) | 1.2449× (4/0/0) | 5.4702× (4/0/0) |
| 3 | linked | changed | 6.4196× (4/0/0) | 1.1277× (2/2/0) | 6.0340× (4/0/0) |
| 3 | linked | steady | 9.0334× (4/0/0) | 1.2047× (4/0/0) | 8.5649× (4/0/0) |
| 3 | memory | paid | 4.9447× (12/0/0) | 4.8430× (12/0/0) | 23.5054× (12/0/0) |
| 3 | memory | short | 7.7719× (4/0/0) | 4.0547× (4/0/0) | 7.1184× (4/0/0) |
| 3 | memory | long | 3.2157× (4/0/0) | 3.4698× (4/0/0) | 34.8810× (4/0/0) |
| 3 | memory | changed | 4.8375× (4/0/0) | 8.0736× (4/0/0) | 52.3035× (4/0/0) |
| 3 | memory | steady | 2.3237× (4/0/0) | 3.2215× (4/0/0) | 131.1709× (4/0/0) |

### Loss and tie IDs across all five families

| Run | Block | Reference | Loss IDs | Tie IDs |
| --- | --- | --- | --- | --- |
| 1 | paid | Phase | 6 | none |
| 1 | paid | Invariant | 48, 50, 54, 58 | none |
| 1 | paid | Native | 16 | none |
| 1 | steady | Phase | none | none |
| 1 | steady | Invariant | 11, 55, 63 | none |
| 1 | steady | Native | none | none |
| 2 | paid | Phase | 5 | none |
| 2 | paid | Invariant | 5, 36, 49, 57, 58, 61 | none |
| 2 | paid | Native | 16 | none |
| 2 | steady | Phase | none | none |
| 2 | steady | Invariant | 11, 51 | none |
| 2 | steady | Native | none | none |
| 3 | paid | Phase | none | none |
| 3 | paid | Invariant | 50, 58 | none |
| 3 | paid | Native | 16 | none |
| 3 | steady | Phase | none | none |
| 3 | steady | Invariant | none | none |
| 3 | steady | Native | none | none |

### Concord routes

Each paid history contributes four routes from its repeated trace. Each steady session contributes six routes. All three processes agree on the traces.

| Family | Block | Route counts |
| --- | --- | --- |
| pair | paid | D 48 |
| pair | steady | D 24 |
| hidden | paid | K 48 |
| hidden | steady | K 24 |
| singular | paid | K 48 |
| singular | steady | K 24 |
| linked | paid | S 48 |
| linked | steady | S 24 |
| memory | paid | W 48 |
| memory | steady | W 24 |
