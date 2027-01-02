export OMP_NUM_THREADS=1
BUILD=../../build/spectrum
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
DRIFT=cd ../axis/transfer && { sed '/^const cases=/,$$d' check.js; cat ../../spectrum/lab/drift.js; } | node -

.PHONY: native parent legacy test frozen draw measure check

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../axis native

parent:
	$(MAKE) -C ../axis -f Release.mk replay-all

legacy: native
	node lab/campaign.js "$$(cat ../axis/evidence/SEED)" >$(BUILD)/legacy.json
	$(DRIFT) "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/drift.json

test: native
	node tests/policy.js
	python3 -B tests/sensitivity.py >$(BUILD)/sensitivity.json
	python3 -B tests/faults.py >$(BUILD)/faults.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../axis -f Release.mk verify

draw: frozen native
	node lab/campaign.js "$$(cat evidence/SEED)" >$(BUILD)/campaign.json
	node lab/mixed.js "$$(cat evidence/SEED)" >$(BUILD)/mixed.json
	$(DRIFT) "$$(cat ../../spectrum/evidence/SEED)" >../$(BUILD)/moving.json

measure: frozen native
	for f in race repeat2 repeat3; do $(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/$$f.json || exit 1; done

check: frozen native
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json evidence/repeat2.json evidence/repeat3.json
