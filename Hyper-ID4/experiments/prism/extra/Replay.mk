EXTRA = ../../build/prism/extra
.PHONY: extended extras

extended: replay extras

extras: verify
	mkdir -p $(EXTRA)
	node extra/long.js >$(EXTRA)/long.json
	cmp extra/long.json $(EXTRA)/long.json
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' | node >$(EXTRA)/example.txt
	cmp extra/example.txt $(EXTRA)/example.txt
	python3 -B bench/panels.py >$(EXTRA)/panel.json
	for r in 2 3; do node bench/race.js verify $(EXTRA)/panel.json bench/run$$r/ledger.json >$(EXTRA)/run$$r.json && python3 -B bench/audit.py bench/run$$r/ledger.json $(EXTRA)/run$$r.json || exit 1; done
	python3 -B extra/compare.py $(EXTRA) >$(EXTRA)/comparison.tsv
	cmp extra/comparison.tsv $(EXTRA)/comparison.tsv
