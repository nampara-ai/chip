BUILD = ../../build/weave
PY = python3 -B
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: frozen verify check replay parent lab native bench tests example bundle viewer browser race

$(BUILD):
	mkdir -p $@

frozen: | $(BUILD)
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../confluence verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

check: verify tests lab native bench example viewer

replay: check browser

parent:
	$(MAKE) -C ../confluence replay

tests lab native bench: frozen
	$(MAKE) -C $@ check

example: frozen
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/actual.txt
	printf 'interior 16384n 1\nfalse true\n' | cmp - $(BUILD)/actual.txt

bundle: frozen
	node app/build.js $(BUILD)/Weave.html
	cmp app/Weave.html $(BUILD)/Weave.html

viewer: bundle
	node app/verify.js

browser: bundle
	cd app && $(PY) browser.py ../$(BUILD)

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
