# Follow one bit

Open [Context.html](Context.html) in a browser with scripts enabled. It is self-contained and runs offline. The embedded compiler builds the circuits and evaluates queries locally.

## Try this sequence

1. Reset. The last digit increments to six and XORs its value into the first digit. The first digit carried a residual one across fifteen handoffs. The second wire sees that odd residual and adds eight. At clock 94, active RAM starts with hexadecimal F and the muted copy starts with seven. Both copies used the same initial state and instruction bytes.
2. Step back one clock. Both copies still agree. Return to the delivery and choose **Next carry**. At round two the second stage has run twice in the active circuit and once in the muted copy. Its first subsequent carry arrives in round three in the muted copy.
3. Set **First step** to one. The lower input is now uniquely determined on carry. The final gate always sees zero in the first digit. The rank decoder qualifies. Choose a large clock position and inspect a stage, then move a single tick either way.
4. Set **First step** to five again. Under **When to compile**, choose a short request several times and then a long one. Change the expected number of calls to start a new plan. Compare the original median estimator to the experimental interpolation. This panel uses the active circuit and checks each endpoint separately.

## Cross-check

The lower d−1 digits form a packed residue X modulo B = 16^(d−1). Each round adds k before feedback. The next top visit is in ceil((B−X)/k) rounds. If its residual is r and the updated top value is y, the new low digit is (r XOR y) plus eight modulo sixteen on an enabled odd signal. The muted variant always omits the eight. Track the correction relative to r, signed, and count the odd signals. The top and post-visit low digit have at most 256 joint values. Repeated intervals therefore admit quotient and remainder evaluation.

The total unwrapped progress over n rounds is kn plus all corrections. Each correction stays inside the low digit, so crosses no higher boundary. Higher store counts are quotient differences at each power of sixteen. The first store costs six clocks per round and each higher visit costs an additional seven with its return jump. The [lab oracle](control.js) inverts that formula by bisection and uses the scalar chip for the preceding complete round and unfinished suffix. It checks states, elapsed clocks, public bits and every transfer count. For accelerated calls it also checks round and partial counts. This oracle is specific to this demonstration and stays outside the compiler.

The numerical suite spans 384 control combinations, 16,896 main endpoint checks and 8,064 short scalar comparisons. Changing one result digit per lane causes 768 expected failures. The two feedback variants change next-carry timing on 240 combinations. The browser test covers seven viewport widths, both selectors, invalid input, a deliberately damaged oracle, and offline operation.
