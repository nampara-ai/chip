export OMP_NUM_THREADS=1
BUILD=../../build/axis
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)

.PHONY: native parent legacy test frozen draw measure check

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../lattice native

parent:
	$(MAKE) -C ../lattice -f Release.mk replay-all

legacy: native
	cd ../lattice/lab && { sed '/^function exercise/,$$d' campaign.js; cat ../../axis/lab/legacy.js; } | node - "$$(cat ../evidence/SEED)" >../$(BUILD)/legacy.json
	cd ../lattice/transfer && sed 's@require("../web/lattice.js")@require("../../axis/web/axis.js")@' check.js | node - "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/relay.json
	cmp ../lattice/evidence/transfer.json $(BUILD)/relay.json

test: native
	node tests/calendar.js
	node tests/coordinates.js
	node tests/policy.js
	python3 -B tests/sensitivity.py >$(BUILD)/sensitivity.json
	python3 -B tests/faults.py >$(BUILD)/faults.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../lattice verify
	cd ../lattice && sha256sum --quiet -c TRANSFER.sha256

draw: frozen native
	node lab/campaign.js "$$(cat evidence/SEED)" >$(BUILD)/campaign.json

measure: frozen native
	for f in race repeat2 repeat3; do $(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/$$f.json || exit 1; done

check: frozen native
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json evidence/repeat2.json evidence/repeat3.json
