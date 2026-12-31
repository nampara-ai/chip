PY = python3 -B
NODE = node
BUILD = ../../build/cascade
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1

.PHONY: check verify frozen lab test arithmetic audit browser replay race parent

check: verify lab test arithmetic audit
replay: check browser

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	sed 's|  web/cascade.js$$|  web/first.js|' FIRST.sha256 | sha256sum --quiet -c -
	$(MAKE) -C ../weighted frozen

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C ../weighted verify
	$(MAKE) -C app verify
	$(MAKE) -C bench verify
	$(MAKE) -C bench/repeat verify

lab: frozen
	$(MAKE) -C lab check
	$(MAKE) -C lab/repeat check
	$(MAKE) -C lab -f extra.mk check

test: frozen | $(BUILD)
	$(NODE) tests/inputs.js
	$(NODE) tests/random.js
	$(NODE) tests/periods.js
	$(NODE) tests/orbits.js
	$(NODE) tests/wide.js >$(BUILD)/wide.json
	cmp tests/wide.json $(BUILD)/wide.json
	$(MAKE) -C app test
	$(MAKE) -C bench replay
	$(MAKE) -C bench/repeat replay

arithmetic: frozen | $(BUILD)
	$(PY) tests/bound.py >$(BUILD)/bound.json
	cmp tests/bound.json $(BUILD)/bound.json
	cat $(BUILD)/bound.json

audit: frozen
	$(MAKE) -C native/revised check

browser: frozen
	$(MAKE) -C app browser

parent:
	$(MAKE) -C ../weighted replay

race: frozen | $(BUILD)
	$(MAKE) -C bench/repeat race CPU=$(CPU)
	$(MAKE) -C native race CPU=$(CPU)
