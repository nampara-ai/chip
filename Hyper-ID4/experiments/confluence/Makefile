BUILD = ../../build/confluence
PY = python3 -B
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: frozen verify check replay parent lab native bench tests control example comparison bundle viewer browser race

$(BUILD):
	mkdir -p $@

frozen: | $(BUILD)
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../quotient verify
	$(MAKE) -C comparison frozen
	node web/bind.js >$(BUILD)/stages.js
	cmp web/stages.js $(BUILD)/stages.js

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

check: verify tests control lab native bench comparison example viewer

replay: check browser

parent:
	$(MAKE) -C ../quotient replay

tests control lab native bench comparison: frozen
	$(MAKE) -C $@ check

example: frozen
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/actual.txt
	printf '10n 25n true\ntrue 0\n' | cmp - $(BUILD)/actual.txt

bundle: frozen
	$(PY) app/export.py >$(BUILD)/images.json
	node app/build.js $(BUILD)/images.json $(BUILD)/Confluence.html
	cmp app/Confluence.html $(BUILD)/Confluence.html

viewer: bundle
	node app/verify.js $(BUILD)/images.json

browser: bundle
	cd app && $(PY) browser.py ../$(BUILD)

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
	$(MAKE) -C comparison race CPU=$(CPU)
