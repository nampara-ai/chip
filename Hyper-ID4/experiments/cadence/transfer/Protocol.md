# Shift handover

The test author designed this workload after the Cadence freeze at `7a38a96`, using the public Foundry factory contract and the Cadence entry point. The author did not inspect the Cadence implementation, proofs, test cases, benchmarks or results during design. Development runs exercised the public interfaces before the fresh seed draw.

## Reproduction

Run `node transfer/check.js SEED` from the Cadence directory. Supply one nonempty string. Each draw hashes the UTF-8 JSON array of that string and a zero-based draw number with SHA-256, reads the first four bytes as an unsigned little-endian integer and takes the remainder modulo the requested range. The scenario count and checks stay fixed across seeds.

Publish the generator and this protocol before drawing the evaluation seed. Retain the seed, revision, Node version and first result, including any failure. The program stops on the first mismatch and reports the seed and scenario index on standard error. A failed query includes the starting snapshot, schedule, watch and duration. Success emits one JSON line. The SHA-256 digest covers newline-delimited JSON records for configurations, initial snapshots, edits, query arguments, results and logical costs. BigInt values carry an `n` suffix. Timing is outside this test.

## The shift

Each of 32 shifts starts with a synthetic handover snapshot. Queues, cursor, bus and long counters represent inherited stock and totals. The absolute start is a small displacement from a power of two with exponent 54, 97, 513 or 4080. The test checks continuation from these inputs. It makes no claim about a specific prior history producing them.

Three cells share a deadline. A busy feeder has short periods. A second station uses periods near one billion. Both have pulses at the handover bell. The watched cell rotates through all three positions in the configuration and has six to sixteen lanes. Five randomly placed lanes have their first pulse at the bell. The cursor points at a full lane with capacity 16, 256 or 4096. Two lanes need one parcel each, another lane is full and a fifth needs one parcel with its feed switched off. Other feeds run during the lead-in.

| Operator action | Required observation |
| --- | --- |
| Check before the bell | Zero duration preserves the snapshot. A blocked watch through the preceding tick misses. |
| Watch the bell three ways | The cursor lane ships and refills. Exactly two lanes rise to full and the other saturated lane blocks. All three watch results agree on the complete state and costs. |
| Reopen the closed feed one tick before the bell | The full watch now reports three lanes together. |
| Pause the packer at that same fork | Both saturated lanes block together. A shipment watch misses until the tick before the next service. |
| Stop the cursor lane's feed and restart packing | Its first shipment reduces inventory by one across a hexadecimal digit boundary. |
| Restore the feed and run five service periods plus a remainder | Splitting at a seeded interior tick preserves every state field and the sums of calls and clocks. |

Each shift also gets a fresh pair of builds with a local time origin. Subtract a multiple of one billion from the starting tick and add that offset to every phase modulo its period. This preserves each pulse because the sum of tick and phase is unchanged modulo the period. The full watch must reproduce the lane list, cell states and costs at the translated time.

## Acceptance

The 32 original configurations and 32 translated configurations produce 416 queries and 192 edit checks. Expected hit counts are 96 full, 64 shipped and 64 blocked, with 192 null results including unwatched queries. Every query compares Cadence state and hit against both Foundry direct execution and Chronicle scalar execution. Foundry direct supplies the logical call and clock totals and must step exactly that many guest clocks. Cadence must preserve its inputs. The test also compares each initial state on the original configurations and each edit against Foundry.

This is a bounded check of interactive behavior and logical accounting. The clocks vary widely in absolute time and period. Each individual request spans at most 347 factory ticks. Results apply to these generated scenarios. The engines share the application contract and may share input handling.
