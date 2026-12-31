NODE ?= node
CPU ?= 3
BUILD ?= ../../../../build/weighted/challenger/bench
export OMP_NUM_THREADS = 1

.PHONY: test check verify replay race audit

test: verify replay

check:
	$(NODE) --check ../../bench/cases.js
	$(NODE) --check race.js
	mkdir -p $(BUILD)

verify: check
	$(NODE) race.js verify SEED records > $(BUILD)/verified.json
	cmp summary.json $(BUILD)/verified.json

replay: check
	$(NODE) race.js replay SEED > $(BUILD)/replayed.json
	cmp replay.json $(BUILD)/replayed.json

race: check
	taskset -c $(CPU) $(NODE) race.js measure SEED $(BUILD)/rerun
	$(NODE) race.js verify SEED $(BUILD)/rerun > $(BUILD)/rerun.json

audit: check
	$(NODE) -p '"a".repeat(64)' > $(BUILD)/development.seed
	taskset -c $(CPU) $(NODE) race.js measure $(BUILD)/development.seed $(BUILD)/development
	$(NODE) race.js verify $(BUILD)/development.seed $(BUILD)/development > $(BUILD)/development.json
