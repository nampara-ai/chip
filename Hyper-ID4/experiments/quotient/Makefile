BUILD = ../../build/quotient
PY = python3 -B
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: frozen verify check replay parent lab stress native bench tests bundle viewer browser race

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../context verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

check: verify tests lab stress native bench viewer

replay: check browser

parent:
	$(MAKE) -C ../context replay

lab stress native bench: frozen
	$(MAKE) -C $@ check

tests: frozen | $(BUILD)
	node tests/check.js
	node tests/maps.js
	node tests/faults.js >$(BUILD)/faults.json
	cmp tests/faults.json $(BUILD)/faults.json
	$(PY) tests/unique.py >$(BUILD)/unique.json
	cmp tests/unique.json $(BUILD)/unique.json
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/actual.txt
	printf '125n 80 2 2n\n' | cmp - $(BUILD)/actual.txt

bundle: frozen | $(BUILD)
	$(PY) app/export.py >$(BUILD)/images.json
	node app/build.js $(BUILD)/images.json $(BUILD)/Quotient.html
	cmp app/Quotient.html $(BUILD)/Quotient.html

viewer: bundle
	node app/verify.js $(BUILD)/images.json

browser: bundle
	cd app && $(PY) browser.py ../$(BUILD)

race: frozen | $(BUILD)
	$(MAKE) -C bench race CPU=$(CPU)
