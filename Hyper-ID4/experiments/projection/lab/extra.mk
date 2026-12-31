PY = python3 -B
BUILD = ../../../build/projection/lab

.PHONY: check faults native

check: faults native

$(BUILD):
	mkdir -p $@

faults: | $(BUILD)
	$(PY) faults.py >$(BUILD)/faults.txt
	cmp faults.txt $(BUILD)/faults.txt
	cat $(BUILD)/faults.txt

native: | $(BUILD)
	$(PY) native.py >$(BUILD)/native.json
	cmp native.json $(BUILD)/native.json
	cat $(BUILD)/native.json
