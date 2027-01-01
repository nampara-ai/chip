export OMP_NUM_THREADS=1
BUILD=../../build/lattice
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
.PHONY: native parent history

native:
	mkdir -p $(BUILD)
	$(MAKE) -C ../helix native

parent:
	$(MAKE) -C ../helix -f Release.mk replay-all

history: native
	cd ../helix/lab && { sed -e 's@require("../web/helix.js")@require("../../lattice/web/lattice.js")@' -e '/^function campaign/,$$d' campaign.js; cat ../../lattice/lab/history.js; } | node - >../$(BUILD)/history.json

.PHONY: baseline test frozen draw measure verify replay

baseline: native
	cd ../helix/transfer && sed 's@require("../web/helix.js")@require("../../lattice/web/lattice.js")@' check.js | node - "$$(cat ../evidence/TRANSFER_SEED)" >../$(BUILD)/relay.json
	cmp ../helix/evidence/transfer.json $(BUILD)/relay.json

test: native history baseline
	cd ../helix/tests && { sed -e 's@require("../web/helix.js")@require("../../lattice/web/lattice.js")@' -e '/^function dispatch/,$$d' selector.js; echo 'parity();console.log(JSON.stringify(stats))'; } | node -
	node tests/receivers.js
	node tests/split.js
	node tests/policy.js
	python3 -B tests/sensitivity.py >$(BUILD)/sensitivity.json

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../helix verify
	cd ../helix && sha256sum --quiet -c TRANSFER.sha256

draw: frozen native
	node lab/campaign.js "$$(cat evidence/SEED)" >$(BUILD)/campaign.json

measure: frozen native
	for f in race repeat2 repeat3; do $(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/$$f.json || exit 1; done

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

replay: verify test draw
	for f in history sensitivity campaign; do cmp evidence/$$f.json $(BUILD)/$$f.json || exit 1; done
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json evidence/repeat2.json evidence/repeat3.json
