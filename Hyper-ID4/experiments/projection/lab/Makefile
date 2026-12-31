PY = python3 -B
BUILD = ../../../build/projection/lab

.PHONY: check

check:
	mkdir -p $(BUILD)
	$(PY) draw.py "$$(cat SEED)" > $(BUILD)/results.json
	cmp results.json $(BUILD)/results.json
