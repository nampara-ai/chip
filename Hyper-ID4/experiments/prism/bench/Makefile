BUILD = ../../../build/prism/bench
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
PANEL = $(BUILD)/episodes.json
PY = python3 -B
export OMP_NUM_THREADS = 1
.PHONY: prepare frozen dev race check

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../../relay verify

prepare: | $(BUILD)
	$(PY) panels.py >$(PANEL)

dev: prepare
	node race.js dev $(PANEL) >$(BUILD)/dev.json
	$(PY) audit.py $(BUILD)/dev.json

race: frozen prepare
	taskset -c $(CPU) node race.js measure $(PANEL) >$(BUILD)/ledger.json
	node race.js verify $(PANEL) $(BUILD)/ledger.json >$(BUILD)/summary.json
	$(PY) audit.py $(BUILD)/ledger.json $(BUILD)/summary.json

check: frozen prepare
	node race.js verify $(PANEL) ledger.json >$(BUILD)/replay.json
	cmp summary.json $(BUILD)/replay.json
	$(PY) audit.py ledger.json summary.json
