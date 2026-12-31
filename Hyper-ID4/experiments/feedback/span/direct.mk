PY = python3 -B
BUILD = ../../../build/feedback/span
.PHONY: check

check:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	mkdir -p $(BUILD)
	$(PY) direct.py >$(BUILD)/direct.json
	cmp direct.json $(BUILD)/direct.json
