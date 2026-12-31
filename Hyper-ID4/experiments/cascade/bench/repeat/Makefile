NODE = node
CPU ?= 3
BUILD = ../../../../build/cascade/bench/repeat
export OMP_NUM_THREADS = 1

.PHONY: check verify replay race
check: verify replay

$(BUILD):
	mkdir -p $@

verify: | $(BUILD)
	$(NODE) ../race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	$(NODE) compare.js >$(BUILD)/comparison.json
	cmp comparison.json $(BUILD)/comparison.json

replay: | $(BUILD)
	$(NODE) ../race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json
	cmp ../replay.json replay.json

race: | $(BUILD)
	taskset -c $(CPU) $(NODE) ../race.js measure >$(BUILD)/fresh.json
	$(NODE) ../race.js verify $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	$(NODE) ../race.js replay $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
