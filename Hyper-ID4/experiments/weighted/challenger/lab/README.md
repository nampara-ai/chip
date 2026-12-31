# Policy regression

Run `make check` here with Python and Node. The [adapter](regression.py) reuses both previously disclosed samples. All inputs and answer formulas come from the [frozen lab](../../lab/Protocol.md). Treat these checks as regressions on known inputs. The selector and its training data stay separate from the oracle.

For each replay, the adapter makes a temporary copy of the original lab scripts. It redirects the JavaScript import to [selector.js](../selector.js) and enables automatic execution alongside forced weighting for the archived Projection cases. Each source substitution must occur exactly once. The originals stay unchanged.

The adapter compares each result with its archived record, including the regenerated input and answer digests, arithmetic metadata, work totals for forced execution and rejection checks. The one expected change is twice as many Projection calls with both policies enabled. Automatic route timing stays outside this comparison.

## Recorded result

After verifying both manifests at freezes `acfe566` and `707998b`, the CPU 1 [replay](regression.json) matched all 4,736 direct requests. Each policy received 1,512 Weighted and 856 Projection calls. The 752 clock inversions, 1,952 split checks and 1,760 deliberate answer corruptions are additional controls on the Weighted sample. The recorded JSON matched the development replay byte for byte.
