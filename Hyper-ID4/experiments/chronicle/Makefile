export OMP_NUM_THREADS = 1
BUILD = ../../build/chronicle
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN = taskset -c $(CPU)
PY = python3 -B

.PHONY: dev test audit frozen verify replay app draw measure check baseline

$(BUILD):
	mkdir -p $@

baseline:
	$(MAKE) -C ../continuity replay

test:
	@set -e; for suite in select clock history laws wide structure fabric connect factory; do node tests/$$suite.js; done

audit: | $(BUILD)
	ASAN_OPTIONS=detect_leaks=0 $(PIN) node lab/race.js audit >$(BUILD)/audit.json

dev: test audit app

app: | $(BUILD)
	node app/bundle.js $(BUILD)/Chronicle-Factory.html

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../continuity frozen

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

draw: frozen
	node lab/draw.js >evidence/blind.json

measure: frozen
	$(MAKE) -C ../continuity native
	$(PIN) node lab/selector.js 24 >evidence/selection.json
	$(PIN) node lab/measure.js factory >evidence/factory.json
	$(PIN) node lab/measure.js race >evidence/race.json

check:
	node lab/draw.js check
	node lab/selector.js check evidence/selection.json
	node lab/measure.js check

replay: verify dev check
