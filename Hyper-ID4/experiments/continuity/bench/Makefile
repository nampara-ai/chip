BUILD = ../../../build/continuity/bench
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
PANEL = $(BUILD)/panel.json
PY = python3 -B
export OMP_NUM_THREADS = 1
.PHONY: prepare frozen dev race check

$(BUILD):
	mkdir -p $@

prepare: | $(BUILD)
	$(PY) panel.py >$(PANEL)

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../../prism verify

dev: prepare
	node run.js dev $(PANEL) >$(BUILD)/dev.json
	node run.js verify $(PANEL) $(BUILD)/dev.json
	$(PY) score.py dev $(PANEL) $(BUILD)/dev.json >$(BUILD)/dev-score.json
	node review.js $(BUILD)/dev.json $(BUILD)/dev-score.json

race: frozen prepare
	taskset -c $(CPU) node run.js measure $(PANEL) >$(BUILD)/ledger.json
	node run.js verify $(PANEL) $(BUILD)/ledger.json
	$(PY) score.py live $(PANEL) $(BUILD)/ledger.json >$(BUILD)/summary.json
	node review.js $(BUILD)/ledger.json $(BUILD)/summary.json

check: frozen prepare
	node run.js verify $(PANEL) ledger.json
	$(PY) score.py live $(PANEL) ledger.json >$(BUILD)/replay.json
	cmp summary.json $(BUILD)/replay.json
	node review.js ledger.json $(BUILD)/replay.json
