export OMP_NUM_THREADS=1
BUILD=../../build/strata
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
CHROME ?= chromium
.PHONY: all native verify frozen test audit app browser draw measure check replay

all: native

include Native.mk

native: engine
	$(MAKE) -C ../mosaic native

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../mosaic verify
	cd ../mosaic && sha256sum --quiet -c TRANSFER.sha256

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

test: native
	node tests/native.js
	node tests/panel.js
	node tests/hierarchy.js
	node tests/selector.js
	node lab/depth.js development 12
	node app/test.js

audit: native
	$(MAKE) -f Native.mk engine-audit

app: native
	node app/server.js

browser: native
	python3 -B app/smoke.py "$(CHROME)"

draw: frozen native
	node lab/draw.js "$$(cat evidence/SEED)" 256 >$(BUILD)/mixed.json
	node lab/depth.js "$$(cat evidence/SEED)" 128 >$(BUILD)/depth.json

measure: frozen native
	$(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/race.json
	$(PIN) node lab/scale.js run "$$(cat evidence/SEED)" >$(BUILD)/scale.json

check: draw
	cmp $(BUILD)/mixed.json evidence/mixed.json
	cmp $(BUILD)/depth.json evidence/depth.json
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json
	node lab/scale.js check "$$(cat evidence/SEED)" evidence/scale.json

replay: verify test audit check
