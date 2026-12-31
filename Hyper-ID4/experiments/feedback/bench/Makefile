NODE = node
CPU ?= 3
BUILD = ../../../build/feedback/bench
export OMP_NUM_THREADS = 1

.PHONY: check verify replay develop race frozen rings
check: verify replay rings

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

develop:
	$(NODE) race.js develop
	$(NODE) rings.js

verify: frozen | $(BUILD)
	$(NODE) race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json

replay: frozen | $(BUILD)
	$(NODE) race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json

rings: frozen | $(BUILD)
	$(NODE) rings.js >$(BUILD)/rings.json
	cmp rings.json $(BUILD)/rings.json

race: frozen | $(BUILD)
	taskset -c $(CPU) $(NODE) race.js measure >$(BUILD)/fresh.json
	$(NODE) race.js verify $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	$(NODE) race.js replay $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
	$(NODE) rings.js >$(BUILD)/fresh-rings.json
	$(MAKE) frozen
