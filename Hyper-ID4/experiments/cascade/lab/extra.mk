PY = python3 -B
BUILD = ../../../build/cascade/lab

.PHONY: check

check:
	mkdir -p $(BUILD)
	$(PY) faults.py >$(BUILD)/faults.txt
	cmp faults.txt $(BUILD)/faults.txt
	cat $(BUILD)/faults.txt
