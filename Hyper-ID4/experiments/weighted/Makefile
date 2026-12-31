PY = python3 -B
NODE = node
BUILD = ../../build/weighted
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1

.PHONY: check verify frozen models test browser lab audit replay race parent
check: verify test audit
replay: check browser

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	cd challenger && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../projection frozen

models: | $(BUILD)
	$(PY) train/fit.py train/calibration.json >$(BUILD)/costs.js
	cmp web/costs.js $(BUILD)/costs.js
	$(PY) challenger/fit.py challenger/calibration.json >$(BUILD)/prices.json
	cmp challenger/prices.json $(BUILD)/prices.json
	$(PY) tests/verify.py tests/timing.json

verify: frozen models
	sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C ../projection verify
	$(MAKE) -C app verify
	$(MAKE) -C bench verify
	$(MAKE) -C challenger/bench verify
	$(MAKE) -C native verify

test: frozen | $(BUILD)
	$(NODE) tests/bounds.js
	$(NODE) tests/run.js >$(BUILD)/deep.json
	cmp tests/results.json $(BUILD)/deep.json
	$(MAKE) -C app test
	$(MAKE) -C bench replay
	$(MAKE) -C challenger/bench replay
	$(MAKE) -C native test
	$(MAKE) -C nonlinear check

lab: frozen
	$(MAKE) -C lab check
	$(MAKE) -C lab -f extra.mk check
	$(MAKE) -C challenger/lab check

audit: lab
	$(MAKE) -C native audit

browser: frozen
	$(MAKE) -C app browser

parent:
	$(MAKE) -C ../projection replay
	$(MAKE) -C ../.. sdk-verify

race: frozen | $(BUILD)
	taskset -c $(CPU) $(NODE) tests/run.js "$$(cat tests/SEED)" time >$(BUILD)/timing.json
	$(PY) tests/verify.py $(BUILD)/timing.json
	$(MAKE) -C bench race CPU=$(CPU)
	$(MAKE) -C challenger/bench race CPU=$(CPU)
	$(MAKE) -C native race CPU=$(CPU)
