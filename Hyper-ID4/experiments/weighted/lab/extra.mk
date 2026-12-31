PY = python3 -B
BUILD = ../../../build/weighted/lab

.PHONY: check guards faults

check: guards faults

$(BUILD):
	mkdir -p $@

guards: | $(BUILD)
	$(PY) guards.py >$(BUILD)/guards.txt
	cmp guards.txt $(BUILD)/guards.txt
	cat $(BUILD)/guards.txt

faults: | $(BUILD)
	$(PY) faults.py >$(BUILD)/faults.txt
	cmp faults.txt $(BUILD)/faults.txt
	cat $(BUILD)/faults.txt
