BUILD = ../../../build/continuity/lab
PY = python3 -B
.PHONY: dev frozen prepare check

$(BUILD):
	mkdir -p $@

dev: | $(BUILD)
	$(PY) splits.py "$$(printf %064d 0)" >$(BUILD)/zero.json

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

prepare: frozen | $(BUILD)
	$(PY) splits.py "$$(cat SEED)" >$(BUILD)/results.json

check: prepare
	cmp results.json $(BUILD)/results.json
