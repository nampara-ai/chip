PY = python3 -B
BUILD = ../../../../build/weighted/challenger/lab

.PHONY: check

check:
	mkdir -p $(BUILD)
	$(PY) regression.py >$(BUILD)/regression.json
	cmp regression.json $(BUILD)/regression.json
	cat $(BUILD)/regression.json
