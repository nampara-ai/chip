# When two runs meet

Open [Confluence.html](Confluence.html) in a recent browser. It runs offline and contains all 32 ROMs in the [holdout](../lab/README.md), their starting states and the digital execution engines.

1. The default view aligns A at clock 32 with B at clock 38. Both processors have exactly the same state. Their transfer counts differ by one. Click +1 to advance both. Switch to Same clock to inspect both runs at B's clock.
2. Select Shift out a bit. Both paths arrive at clock 103 after five returns. Open Ordered transfer counts to inspect the surviving difference. Choose a negative offset to look earlier.
3. Select Flip a preserved bit. The edited bit stays visible to the observer. B needs its own index. Use Start and the large clock preset to compare the same field across time.
4. Select Start inside run A for a match with zero new intervals. Try At public event and Public stop to see delivery on the stopping clock.

The plot marks the first common state recorded by the two indexes. A match can also occur on an earlier intermediate tick that the index does not store. The curve lengths are schematic. The interval totals compare the construction of B with and without sharing at 10^100 clocks. In aligned mode a signed offset is applied separately to each path's matching clock. Same clock takes an absolute budget. If a public stop truncates either answer, the displayed clocks show the actual endpoints.

The [model](model.js) walks an independent scalar path from each start to a full state repeat or public delivery. It checks all returned fields against those paths. The [browser test](browser.py) exercises seven widths offline and forces a wrong transfer-history translation. The [programmatic test](verify.js) covers 512 pairs, 11,776 endpoints and 2,048 changed answers. Use `make viewer` and `make browser` in the parent directory to reproduce them.
