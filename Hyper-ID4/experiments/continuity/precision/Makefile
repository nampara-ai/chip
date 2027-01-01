BUILD = ../../../build/continuity/precision
PY = python3 -B
.PHONY: prepare check

prepare:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	mkdir -p $(BUILD)
	$(PY) draw.py $(BUILD)

check: prepare
	cmp resume.json $(BUILD)/resume.json
	cmp quiet.json $(BUILD)/quiet.json
	$(PY) ../bench/panel.py >$(BUILD)/panel.json
	node ../bench/run.js verify $(BUILD)/panel.json ledger.json
	$(PY) ../bench/score.py live $(BUILD)/panel.json ledger.json >$(BUILD)/replay.json
	cmp summary.json $(BUILD)/replay.json
	node ../bench/review.js ledger.json $(BUILD)/replay.json
	node ../separate/evaluate.js check ../precision/evaluation.json
	node ../separate/arrival.js >$(BUILD)/arrival.json
	cmp ../separate/arrival.json $(BUILD)/arrival.json
