PY = python3 -B
BUILD = ../../../../build/cascade/lab/repeat

.PHONY: check

check:
	cd ../.. && sha256sum --quiet -c FROZEN.sha256
	mkdir -p $(BUILD)
	$(PY) ../study.py "$$(cat SEED)" >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json
