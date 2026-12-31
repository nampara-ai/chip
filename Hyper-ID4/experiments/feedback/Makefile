BUILD = ../../build/feedback
PY = python3 -B
NODE = node
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: verify frozen check replay lab span bench native guards supplemental bundle viewer browser parent race

check: verify lab span bench native guards supplemental viewer

replay: check browser

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../cascade frozen

verify: frozen bundle
	sha256sum --quiet -c EVIDENCE.sha256
	cd ../cascade && sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C bench verify

lab: frozen
	$(MAKE) -C lab check

span: frozen
	$(MAKE) -C span check

bench: frozen
	$(MAKE) -C bench replay rings

native: frozen
	$(MAKE) -C native check

guards: frozen | $(BUILD)
	$(NODE) tests/guards.js
	$(NODE) tests/orbits.js
	$(NODE) tests/faults.js >$(BUILD)/faults.json
	cmp tests/faults.json $(BUILD)/faults.json

supplemental: frozen | $(BUILD)
	cd lab && $(PY) periods.py >../$(BUILD)/group-periods.json
	cmp lab/periods.json $(BUILD)/group-periods.json
	cd bench && $(NODE) periods.js >../$(BUILD)/bench-periods.json
	cmp bench/periods.json $(BUILD)/bench-periods.json
	$(MAKE) -C span -f direct.mk check

bundle: frozen | $(BUILD)
	$(NODE) app/build.js $(BUILD)/Feedback.html
	cmp app/Feedback.html $(BUILD)/Feedback.html

viewer: bundle
	$(NODE) app/verify.js

browser: bundle
	cd app && $(PY) browser.py ../$(BUILD)

parent:
	$(MAKE) -C ../cascade replay

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
