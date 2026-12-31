PY = python3 -B
BUILD = ../../../build/context/rank
.PHONY: dev check controls

$(BUILD):
	mkdir -p $@

controls:
	node controls.js

dev: controls | $(BUILD)
	$(PY) campaign_rank.py "$$(printf '%064d' 0)" >$(BUILD)/zero.json

check: | $(BUILD)
	cd .. && sha256sum --quiet -c FROZEN.sha256
	node controls.js
	$(PY) campaign_rank.py "$$(cat SEED)" >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json
