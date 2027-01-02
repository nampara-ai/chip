export OMP_NUM_THREADS=1
BUILD=../../build/concord
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
SEED=$$(cat evidence/SEED)
OLD=$$(cat ../invariant/evidence/SEED)
HIST=evidence/historical1.json evidence/historical2.json evidence/historical3.json
FRESH=evidence/fresh1.json evidence/fresh2.json evidence/fresh3.json
PRICE=evidence/price1.json evidence/price2.json evidence/price3.json
FIXED=paired kernel words forget signal
REPLACE=sed -e 's@../web/invariant.js@../web/concord.js@' -e 's@../batch/compose.js@../web/concord.js@'
.PHONY: native frozen test parent legacy draw measure check

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../invariant native

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../invariant -f Release.mk verify

parent:
	$(MAKE) -C ../invariant -f Release.mk replay-all

test: native
	for f in $(FIXED);do node tests/$$f.js >$(BUILD)/fixed_$$f.json || exit 1;done
	python3 -B tests/faults.py >$(BUILD)/faults.json

legacy: native
	cd lab && $(REPLACE) ../../invariant/transfer/check.js | node - "$$(cat ../../invariant/evidence/TRANSFER_SEED)" >../$(BUILD)/retest.json
	cd lab && $(REPLACE) ../../invariant/transfer/check.js | node - "$$(cat ../../invariant/evidence/BATCH_SEED)" >../$(BUILD)/newBatch.json
	cd lab && $(REPLACE) ../../invariant/trial/check.js | node - "$$(cat ../../invariant/evidence/TRIAL_SEED)" >../$(BUILD)/trial.json
	for f in retest newBatch trial; do cmp ../invariant/evidence/$$f.json $(BUILD)/$$f.json || exit 1; done

draw: frozen native
	for f in signal grid;do node lab/$$f.js "$(SEED)" >$(BUILD)/$$f.json || exit 1;done

measure: frozen native
	set -C; for i in 1 2 3;do $(PIN) node lab/race.js run "$(OLD)" >evidence/historical$$i.json || exit 1;done
	set -C; for i in 1 2 3;do $(PIN) node lab/race.js run "$(SEED)" >evidence/fresh$$i.json || exit 1;done
	set -C; for i in 1 2 3;do $(PIN) node lab/price.js run "$(SEED)" >evidence/price$$i.json || exit 1;done

check: frozen native
	node lab/race.js check "$(OLD)" $(HIST)
	python3 -B lab/race.py "$(OLD)" $(HIST)
	node lab/race.js check "$(SEED)" $(FRESH)
	python3 -B lab/race.py "$(SEED)" $(FRESH)
	node lab/price.js check "$(SEED)" $(PRICE)
