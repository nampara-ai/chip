PY = python3 -B
NODE = node
BUILD = ../../build/projection
CPU ?= $(shell $(PY) -c "import os; print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1

.PHONY: frozen verify lab test audit browser replay check race inspect

check: verify test audit
replay: check browser

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../dispatch frozen

verify: frozen | $(BUILD)
	sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C ../dispatch verify
	$(MAKE) -C app verify
	$(MAKE) -C bench verify
	$(PY) bench/prefix.py >$(BUILD)/prefix.svg
	cmp bench/prefix.svg $(BUILD)/prefix.svg
	$(MAKE) -C native verify

lab: frozen | $(BUILD)
	$(MAKE) -C lab check
	$(MAKE) -C lab -f extra.mk check

test: frozen | $(BUILD)
	$(NODE) tests/verify.js >$(BUILD)/verify.json
	cmp tests/verify.json $(BUILD)/verify.json
	$(NODE) tests/history.js >$(BUILD)/history.json
	cmp tests/history.json $(BUILD)/history.json
	cat $(BUILD)/verify.json $(BUILD)/history.json
	$(MAKE) -C app test
	$(MAKE) -C bench test
	$(MAKE) -C native test

audit: lab
	$(MAKE) -C native audit

browser: frozen
	$(MAKE) -C app browser

inspect: frozen
	$(MAKE) -C native inspect CPU=$(CPU)

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
	$(MAKE) -C native race deployment CPU=$(CPU)
