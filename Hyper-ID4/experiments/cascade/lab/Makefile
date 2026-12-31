PY = python3 -B
BUILD = ../../../build/cascade/lab

.PHONY: check dev

$(BUILD):
	mkdir -p $@

check: | $(BUILD)
	$(PY) study.py "$$(cat SEED)" >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json

dev: | $(BUILD)
	$(PY) study.py "$$(printf '%064d' 0)" >$(BUILD)/dev.json
