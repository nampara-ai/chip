NODE = node
BUILD = ../../../build/context/bench
CPU ?= 3
export OMP_NUM_THREADS = 1

.PHONY: check dev frozen race

$(BUILD):
	mkdir -p $@

dev:
	$(NODE) race.js develop

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

check: frozen | $(BUILD)
	$(NODE) race.js verify SEED ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	$(NODE) race.js replay SEED ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json
	$(MAKE) frozen

race: frozen | $(BUILD)
	taskset -c $(CPU) $(NODE) race.js measure SEED >$(BUILD)/fresh.json
	$(NODE) race.js verify SEED $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	$(NODE) race.js replay SEED $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
	$(MAKE) frozen
