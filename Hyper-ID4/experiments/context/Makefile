BUILD = ../../build/context
PY = python3 -B
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: frozen verify check replay parent timing lab rank native policy control tests bundle viewer browser race

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	sha256sum --quiet -c FIRST.sha256
	cd adaptive && sha256sum --quiet -c FROZEN.sha256
	cd ../feedback && sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C ../feedback frozen

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

check: verify tests lab rank native timing policy control viewer

replay: check browser

parent:
	$(MAKE) -C ../feedback replay

lab: frozen
	$(MAKE) -C lab check

rank: frozen
	$(MAKE) -C rank check

native: frozen
	$(MAKE) -C native check

timing: frozen
	$(MAKE) -C bench check
	$(MAKE) -C adaptive/race check

policy: frozen | $(BUILD)
	node train/fit.js >$(BUILD)/prices.js
	cmp web/prices.js $(BUILD)/prices.js
	node adaptive/bind.js >$(BUILD)/engine.js
	cmp adaptive/engine.js $(BUILD)/engine.js
	node adaptive/check.js

control: frozen | $(BUILD)
	node control/shared.js check >$(BUILD)/shared.json
	cmp control/summary.json $(BUILD)/shared.json

tests: frozen | $(BUILD)
	node tests/guards.js
	node tests/orbits.js
	node tests/distinct.js >$(BUILD)/initial.json
	cmp tests/distinct.json $(BUILD)/initial.json
	node tests/distinct.js adaptive/race/ledger.json >$(BUILD)/all.json
	cmp tests/complete.json $(BUILD)/all.json
	node tests/faults.js >$(BUILD)/faults.json
	cmp tests/faults.json $(BUILD)/faults.json
	node tests/rank_faults.js >$(BUILD)/rank_faults.json
	cmp tests/rank_faults.json $(BUILD)/rank_faults.json
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/actual.txt
	printf 'context 3 3 3n\nrank 1 3 3n\n' | cmp - $(BUILD)/actual.txt

bundle: frozen | $(BUILD)
	node app/build.js $(BUILD)/Context.html
	cmp app/Context.html $(BUILD)/Context.html

viewer: bundle
	node app/verify.js

browser: bundle
	cd app && $(PY) browser.py ../$(BUILD)

race: frozen | $(BUILD)
	$(MAKE) -C bench race CPU=$(CPU)
	$(MAKE) -C adaptive/race race CPU=$(CPU)
	taskset -c $(CPU) node control/shared.js collect >$(BUILD)/fresh-control.json
