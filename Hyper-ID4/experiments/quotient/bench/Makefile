BUILD = ../../../build/quotient/bench
CPU ?= 3
export OMP_NUM_THREADS = 1
.PHONY: frozen dev check race

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	cd ../../context && sha256sum --quiet -c EVIDENCE.sha256

dev:
	node race.js develop

check: frozen | $(BUILD)
	node race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	node race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json

race: frozen | $(BUILD)
	taskset -c $(CPU) node race.js measure >$(BUILD)/fresh.json
	node race.js verify $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	node race.js replay $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
