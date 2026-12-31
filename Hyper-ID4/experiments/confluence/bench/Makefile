BUILD = ../../../build/confluence/bench
CPU ?= 3
export OMP_NUM_THREADS = 1
.PHONY: frozen dev check race

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	cd ../../quotient && sha256sum --quiet -c EVIDENCE.sha256

dev:
	node race.js develop
	node heap.js develop

check: frozen | $(BUILD)
	node race.js verify ledger.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	node race.js replay ledger.json >$(BUILD)/replay.json
	cmp replay.json $(BUILD)/replay.json
	node heap.js verify ledger.json heap.json >$(BUILD)/memory.json
	cmp memory.json $(BUILD)/memory.json
	python3 -B audit.py ledger.json summary.json heap.json memory.json

race: frozen | $(BUILD)
	taskset -c $(CPU) node race.js measure >$(BUILD)/fresh.json
	taskset -c $(CPU) node heap.js measure $(BUILD)/fresh.json >$(BUILD)/fresh-heap.json
	node race.js verify $(BUILD)/fresh.json >$(BUILD)/fresh-summary.json
	node race.js replay $(BUILD)/fresh.json >$(BUILD)/fresh-replay.json
	node heap.js verify $(BUILD)/fresh.json $(BUILD)/fresh-heap.json >$(BUILD)/fresh-memory.json
	python3 -B audit.py $(BUILD)/fresh.json $(BUILD)/fresh-summary.json $(BUILD)/fresh-heap.json $(BUILD)/fresh-memory.json
