export OMP_NUM_THREADS=1
BUILD=../../build/residue
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
SEED=$$(cat evidence/SEED)
REPLACE=sed -e 's@require("../web/spectrum.js")@require("../../residue/web/residue.js")@'

.PHONY: native parent legacy test frozen draw measure check

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../spectrum native

parent:
	$(MAKE) -C ../spectrum -f Release.mk replay-all

legacy: native
	cd ../spectrum/lab && $(REPLACE) campaign.js | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/legacy.json
	cd ../spectrum/lab && $(REPLACE) mixed.js | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/mixed.json
	cd ../axis/transfer && { sed '/^const cases=/,$$d' check.js; sed 's@spectrum/web/spectrum.js@residue/web/residue.js@' ../../spectrum/lab/drift.js; } | node - "$$(cat ../../spectrum/evidence/SEED)" >../$(BUILD)/moving.json
	cd ../spectrum/transfer && $(REPLACE) -e 's@require.main===module@true@g' check.js | node - "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/prior.json
	python3 -B tests/counts.py $(BUILD)

test: native
	node tests/policy.js --faults >$(BUILD)/policy.json
	node tests/laws.js >$(BUILD)/laws.json
	python3 -B tests/sensitivity.py >$(BUILD)/sensitivity.json
	python3 -B tests/faults.py >$(BUILD)/faults.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../spectrum -f Release.mk verify

draw: frozen native
	node lab/memory.js "$(SEED)" >$(BUILD)/memory.json
	node lab/tail.js "$(SEED)" >$(BUILD)/tail.json
	node lab/dense.js "$(SEED)" >$(BUILD)/dense.json

measure: frozen native
	for f in race repeat2 repeat3; do $(PIN) node lab/race.js run "$(SEED)" >$(BUILD)/$$f.json || exit 1; done

check: frozen native
	node lab/race.js check "$(SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json evidence/repeat2.json evidence/repeat3.json
