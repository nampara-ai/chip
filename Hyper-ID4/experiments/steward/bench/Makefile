BUILD = ../../../build/steward/bench
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
PANEL = $(BUILD)/panel.json
BURSTS = $(BUILD)/bursts.json
export OMP_NUM_THREADS = 1
.PHONY: prepare frozen dev check race

prepare:
	mkdir -p $(BUILD)
	python3 -B panel.py >$(PANEL)
	python3 -B bursts.py $(PANEL) >$(BURSTS)

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../../weave verify

dev: prepare
	node race.js dev $(PANEL) >$(BUILD)/dev.json
	node heap.js dev $(PANEL) $(BUILD)/dev.json >$(BUILD)/fake.json
	node race.js factor-dev $(PANEL) >$(BUILD)/factor-dev.json
	node burst.js dev $(BURSTS) >$(BUILD)/models.json
	python3 -B audit.py $(BUILD)/dev.json $(BUILD)/fake.json $(BUILD)/models.json $(BUILD)/factor-dev.json

check: frozen prepare
	node race.js verify $(PANEL) ledger.json >$(BUILD)/checked.json
	cmp summary.json $(BUILD)/checked.json
	node heap.js verify $(PANEL) ledger.json heap.json summary.json >$(BUILD)/verified.json
	cmp memory.json $(BUILD)/verified.json
	node race.js factor-verify $(PANEL) factorial.json >$(BUILD)/checked-effects.json
	cmp effects.json $(BUILD)/checked-effects.json
	node burst.js verify $(BURSTS) burst.json >$(BUILD)/compared.json
	cmp compared.json $(BUILD)/compared.json
	python3 -B audit.py ledger.json summary.json heap.json memory.json burst.json compared.json factorial.json effects.json

race: frozen prepare
	taskset -c $(CPU) node race.js measure $(PANEL) >$(BUILD)/ledger.json
	taskset -c $(CPU) node race.js factor-measure $(PANEL) >$(BUILD)/factorial.json
	taskset -c $(CPU) node burst.js measure $(BURSTS) >$(BUILD)/burst.json
	taskset -c $(CPU) node heap.js measure $(PANEL) $(BUILD)/ledger.json >$(BUILD)/heap.json
	node race.js verify $(PANEL) $(BUILD)/ledger.json >$(BUILD)/summary.json
	node heap.js verify $(PANEL) $(BUILD)/ledger.json $(BUILD)/heap.json $(BUILD)/summary.json >$(BUILD)/memory.json
	node race.js factor-verify $(PANEL) $(BUILD)/factorial.json >$(BUILD)/effects.json
	node burst.js verify $(BURSTS) $(BUILD)/burst.json >$(BUILD)/compared.json
	python3 -B audit.py $(BUILD)/ledger.json $(BUILD)/summary.json $(BUILD)/heap.json $(BUILD)/memory.json $(BUILD)/burst.json $(BUILD)/compared.json $(BUILD)/factorial.json $(BUILD)/effects.json
