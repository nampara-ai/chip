NODE = node
BUILD = ../../../../build/context/adaptive/race
CPU ?= 3
export OMP_NUM_THREADS = 1

.PHONY: dev check frozen race

$(BUILD):
	mkdir -p $@

dev:
	$(NODE) trial.js develop

frozen:
	cd ../.. && sha256sum --quiet -c FROZEN.sha256
	cd .. && sha256sum --quiet -c FROZEN.sha256

check: frozen | $(BUILD)
	$(NODE) trial.js verify SEEDS ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	$(NODE) trial.js replay SEEDS ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json
	$(MAKE) frozen

race: frozen | $(BUILD)
	taskset -c $(CPU) $(NODE) trial.js measure SEEDS >$(BUILD)/fresh.json
	$(NODE) trial.js verify SEEDS $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	$(NODE) trial.js replay SEEDS $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
	$(MAKE) frozen
