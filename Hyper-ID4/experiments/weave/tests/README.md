# Weave development controls

These are known and constructed inputs. The [fresh draw](../lab/README.md) and [latency study](../bench/README.md) have separate protocols. Run `make check` here to reproduce the records.

## Independent spans

The [wide family](span.js) places an arithmetic counter below a shift and two more digits. The first aligned match has a closed [arithmetic formula](../Proof.md). Eight widths and three edits per width exercised 24 matches, including nonzero clock displacements. The checks compare complete endpoint state, every transfer count and partial clocks around the computed match, the next interaction, later laps and huge horizons. Full scalar evaluation also checked 2,424 boundary states for the two smallest widths. The direct calculation uses a fresh scalar replay over at most two returns to determine final scratch values.

For thirteen low digits, the lag bit is lost on return 18,014,398,509,481,984. The earliest match is at clock 96,076,792,050,570,600. The anchor-only implementation links at clock 384,307,168,202,282,405. The 57 comparisons include a check ruling out a better position on a second candidate interval. This is the count of predicate comparisons in the interior search. Each invokes two prefix evaluations. Discovery, interval construction, signature matching, history translation and endpoint evaluation also take time. [All widths](span.json) are retained.

## Graph and cache limits

[Inherited checks](check.js) compare 15,608 replies on 768 prior small-state programs, including ordinary runs, readback, guards and fallback. A graph root itself takes a slot, so a 4,096-slot default graph hits its slot limit before it could retain 4,096 additional extensions on that root.

The [multistart test](graph.js) compares 30,152 additional replies against scalar histories of those 768 programs. It varies limits and switches, edits five fields one at a time and restores earlier inputs. The test checks full states, count translation, pin totals, the sum of private slots and the exact prefix at every reported crossing. The [results](graph.json) include 2,059 new links, 743 from pre-event search, 1,073 evictions and 16 requests using multiple links in this panel.

A three-byte program advances a pair of RAM digits to a saturating endpoint. The driver enters its prefixes in reverse order. This forces 64 distinct starts into 128 slots with a longest link chain of 63. It checks 13,248 nearby clock and return queries and 128 far endpoints across quiet and publishing configurations. The next admission needs two evictions. The first releases the most recent leaf and displaces the state that would have been the next match. The second releases enough slots to reach the next retained donor. The new path consumes three extensions and crosses 62 links. Metadata mutation probes also check that changing a returned inspection object cannot damage the plan.

## Damage controls

[Fault injection](faults.js) evaluates in-memory copies of the frozen source. The clean and equivalent controls must match. Ten changes must yield observable errors in endpoints, graph structure or work receipts. Two further changes must trigger the crossing or completeness guard. The [witnesses](faults.json) classify the first difference in each case. Bad route accounting and bad processor state have separate consequences.
