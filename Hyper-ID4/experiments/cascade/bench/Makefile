NODE = node
CPU ?= 3
BUILD = ../../../build/cascade/bench
export OMP_NUM_THREADS = 1

.PHONY: check verify replay race pilot

check: verify replay
$(BUILD):
	mkdir -p $@

verify: | $(BUILD)
	$(NODE) race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json

replay: | $(BUILD)
	$(NODE) race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json

race: | $(BUILD)
	taskset -c $(CPU) $(NODE) race.js measure >$(BUILD)/new.json
	$(NODE) race.js verify $(BUILD)/new.json >$(BUILD)/new-summary.json
	$(NODE) race.js replay $(BUILD)/new.json >$(BUILD)/new-replay.json

pilot: | $(BUILD)
	taskset -c $(CPU) $(NODE) race.js pilot >$(BUILD)/pilot.json
