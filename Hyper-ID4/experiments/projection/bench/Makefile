NODE = node
PY = python3 -B
BUILD = ../../../build/projection/bench
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
SUITES = main short long
export OMP_NUM_THREADS = 1

.PHONY: verify test race audit

$(BUILD):
	mkdir -p $@

verify: | $(BUILD)
	set -e; for s in $(SUITES); do \
	    $(NODE) race.js $$s verify SEED $$s.json >$(BUILD)/$$s-summary.json; \
	    cmp $$s-summary.json $(BUILD)/$$s-summary.json; \
	done

test: | $(BUILD)
	set -e; for s in $(SUITES); do \
	    $(NODE) race.js $$s replay SEED; \
	done >$(BUILD)/replay.jsonl
	cmp replay.jsonl $(BUILD)/replay.jsonl
	cat $(BUILD)/replay.jsonl

race: | $(BUILD)
	set -e; for s in $(SUITES); do \
	    taskset -c $(CPU) $(NODE) race.js $$s measure SEED >$(BUILD)/$$s.json; \
	    $(NODE) race.js $$s verify SEED $(BUILD)/$$s.json >$(BUILD)/$$s-fresh.json; \
	    cat $(BUILD)/$$s-fresh.json; \
	done

audit: | $(BUILD)
	$(PY) -c 'print("a"*64)' >$(BUILD)/dev.seed
	set -e; for s in $(SUITES); do \
	    taskset -c $(CPU) $(NODE) race.js $$s audit $(BUILD)/dev.seed; \
	done
