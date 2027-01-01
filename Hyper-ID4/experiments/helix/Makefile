export OMP_NUM_THREADS=1
BUILD=../../build/helix
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
.PHONY: all native parent legacy
all: native

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../strata native

parent:
	$(MAKE) -C ../strata -f Release.mk replay-all

legacy: native
	cd ../strata/transfer && { sed '/^const S=require/d; /^function main/,$$d' check.js; cat ../../helix/lab/legacy.js; } | node - >../$(BUILD)/legacy.json

.PHONY: prior

prior: native
	cd ../strata/lab && { sed '/^function packet/,$$d' race.js; cat ../../helix/lab/prior.js; } | node - check "$$(cat ../evidence/SEED)" >../$(BUILD)/prior.json
.PHONY: test frozen verify draw measure replay

test: native legacy prior
	node tests/anchor.js
	node tests/fiber.js
	node tests/selector.js
	python3 -B tests/sensitivity.py >$(BUILD)/sensitivity.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../strata verify
	cd ../strata && sha256sum --quiet -c TRANSFER.sha256

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

draw: frozen native
	node lab/campaign.js "$$(cat evidence/SEED)" >$(BUILD)/campaign.json

measure: frozen native
	for f in race repeat2 repeat3; do $(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/$$f.json || exit 1; done
	cd ../strata/transfer && { sed '/^function exercise/,$$d' check.js; cat ../../helix/lab/sequence.js; } | $(PIN) node - run "$$(cat ../../helix/evidence/SEED)" >../$(BUILD)/sequence.json

replay: verify test draw
	for f in sensitivity prior legacy campaign; do cmp evidence/$$f.json $(BUILD)/$$f.json || exit 1; done
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json evidence/repeat2.json evidence/repeat3.json
	cd ../strata/transfer && { sed '/^function exercise/,$$d' check.js; cat ../../helix/lab/sequence.js; } | node - check "$$(cat ../../helix/evidence/SEED)" ../../helix/evidence/sequence.json
