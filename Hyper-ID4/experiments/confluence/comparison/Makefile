BUILD = ../../../build/confluence/comparison
CPU ?= 3
export OMP_NUM_THREADS = 1
.PHONY: check frozen race

$(BUILD):
	mkdir -p $@

frozen: | $(BUILD)
	cd .. && sha256sum --quiet -c FROZEN.sha256
	sha256sum --quiet -c PANEL.sha256
	node bind.js >$(BUILD)/race.js
	cmp race.js $(BUILD)/race.js

check: frozen
	node race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	node race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json

race: frozen
	taskset -c $(CPU) node race.js measure >$(BUILD)/fresh.json
	node race.js verify $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	node race.js replay $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
