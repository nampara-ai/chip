PY = python3 -B
BUILD = ../../../build/quotient/lab
.PHONY: dev oracle check

$(BUILD):
	mkdir -p $@

dev: | $(BUILD)
	$(PY) study.py "$$(printf '%064d' 0)" >$(BUILD)/zero.json

oracle: | $(BUILD)
	$(PY) study.py "$$(printf '%064d' 0)" oracle >$(BUILD)/oracle.json

check: | $(BUILD)
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(PY) study.py "$$(cat SEED)" >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json
