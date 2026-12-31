PY = python3 -B
BUILD = ../../../build/weighted/lab

.PHONY: check fresh prior

check: fresh prior

$(BUILD):
	mkdir -p $@

fresh: | $(BUILD)
	$(PY) study.py "$$(cat SEED)" >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json

prior: | $(BUILD)
	$(PY) study.py prior >$(BUILD)/projection.json
	cmp projection.json $(BUILD)/projection.json
