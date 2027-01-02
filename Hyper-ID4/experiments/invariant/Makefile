export OMP_NUM_THREADS=1
BUILD=../../build/invariant
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
SEED=$$(cat evidence/SEED)
REPLACE=sed -e 's@require("../web/spectrum.js")@require("../../invariant/web/invariant.js")@'
SUB=sed -e 's@require("../web/residue.js")@require("../../invariant/web/invariant.js")@' -e 's@require.main===module@true@g'
SPEED=evidence/speed1.json evidence/speed2.json evidence/speed3.json
CHOICE=evidence/selection1.json evidence/selection2.json evidence/selection3.json

.PHONY: native parent legacy test frozen draw measure check

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../residue native

parent:
	$(MAKE) -C ../residue -f Release.mk replay-all

legacy: native
	cd ../spectrum/lab && $(REPLACE) campaign.js | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/legacy.json
	cd ../spectrum/lab && $(REPLACE) mixed.js | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/mixed.json
	cd ../axis/transfer && { sed '/^const cases=/,$$d' check.js; sed 's@spectrum/web/spectrum.js@invariant/web/invariant.js@' ../../spectrum/lab/drift.js; } | node - "$$(cat ../../spectrum/evidence/SEED)" >../$(BUILD)/moving.json
	cd ../spectrum/transfer && $(REPLACE) -e 's@require.main===module@true@g' check.js | node - "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/prior.json
	python3 -B ../residue/tests/counts.py $(BUILD)
	cd ../residue/lab && for f in memory tail dense;do $(SUB) $$f.js | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/$$f.json || exit 1; done
	cd ../residue/transfer && $(SUB) check.js | node - "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/historical.json

test: native
	for f in trajectory algebra observer sparse policy;do node tests/$$f.js >$(BUILD)/$$f.json || exit 1;done
	python3 -B tests/faults.py >$(BUILD)/faults.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../residue -f Release.mk verify

draw: frozen native
	for f in observers clocks long;do node lab/$$f.js "$(SEED)" >$(BUILD)/$$f.json || exit 1;done

measure: frozen native
	set -C; for i in 1 2 3;do $(PIN) bash lab/speed.sh run "$(SEED)" >evidence/speed$$i.json || exit 1;done
	set -C; for i in 1 2 3;do $(PIN) node lab/selection.js run "$(SEED)" >evidence/selection$$i.json || exit 1;done

check: frozen native
	bash lab/speed.sh check "$(SEED)" $(addprefix ../,$(SPEED))
	node lab/selection.js check "$(SEED)" $(CHOICE)
	python3 -B lab/selection.py "$(SEED)" $(CHOICE)
