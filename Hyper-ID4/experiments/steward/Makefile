BUILD = ../../build/steward
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
.PHONY: frozen verify check replay parent lab native bench tests train example calibrate race

$(BUILD):
	mkdir -p $@

frozen: | $(BUILD)
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../weave verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

check: verify lab native bench tests train example

replay: check parent

parent:
	$(MAKE) -C ../weave replay

tests lab native bench: frozen
	$(MAKE) -C $@ check

train: frozen
	node train/fit.js train/ledger.json >$(BUILD)/prices.js
	cmp $(BUILD)/prices.js web/prices.js

calibrate: frozen
	taskset -c $(CPU) node train/fit.js sample >$(BUILD)/calibration.json
	node train/fit.js $(BUILD)/calibration.json >$(BUILD)/fitted.js

example: frozen
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/actual.txt
	printf 'admit resident 0 dense\n' | cmp - $(BUILD)/actual.txt

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
