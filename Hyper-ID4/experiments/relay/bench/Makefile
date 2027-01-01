BUILD = ../../../build/relay/bench
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
KNOWN = $(BUILD)/known-input.json
BLIND = $(BUILD)/blind-input.json
BASE = ../../steward/bench
PY = python3 -B
export OMP_NUM_THREADS = 1
.PHONY: frozen known fresh dev race check

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../../steward verify

known: | $(BUILD)
	$(PY) $(BASE)/panel.py >$(BUILD)/episodes.json
	$(PY) $(BASE)/bursts.py $(BUILD)/episodes.json >$(KNOWN)

fresh: frozen | $(BUILD)
	$(PY) draw.py SEED $(BLIND) >$(BUILD)/draw.json

dev: known
	$(PY) draw.py dev $(BUILD)/development.json >$(BUILD)/dev-draw.json
	node race.js dev $(KNOWN) >$(BUILD)/dev-known.json
	node race.js dev $(BUILD)/development.json >$(BUILD)/dev-fresh.json
	$(PY) review.py $(BUILD)/dev-draw.json $(BUILD)/dev-known.json $(BUILD)/dev-fresh.json

race: known fresh
	taskset -c $(CPU) node race.js measure $(KNOWN) >$(BUILD)/known.json
	taskset -c $(CPU) node race.js measure $(BLIND) >$(BUILD)/blind.json
	node race.js verify $(KNOWN) $(BUILD)/known.json >$(BUILD)/known-score.json
	node race.js verify $(BLIND) $(BUILD)/blind.json >$(BUILD)/blind-score.json
	$(PY) review.py $(BUILD)/draw.json $(BUILD)/known.json $(BUILD)/known-score.json $(BUILD)/blind.json $(BUILD)/blind-score.json

check: known fresh
	cmp draw.json $(BUILD)/draw.json
	node race.js verify $(KNOWN) known.json >$(BUILD)/known-check.json
	node race.js verify $(BLIND) blind.json >$(BUILD)/blind-check.json
	cmp known-score.json $(BUILD)/known-check.json
	cmp blind-score.json $(BUILD)/blind-check.json
	$(PY) review.py draw.json known.json known-score.json blind.json blind-score.json
