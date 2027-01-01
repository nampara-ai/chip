export OMP_NUM_THREADS=1
BUILD=../../build/cadence
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
FLAGS=-std=c17 -Wall -Wextra -Wpedantic -Werror -Inative
CORE=native/schedule.c native/schedule.h
.PHONY: native
native: $(BUILD)/cadence.node

$(BUILD):
	mkdir -p $@

$(BUILD)/verified.h: web/library.js web/costs.js ../foundry/web/cell.js ../continuity/web/scalar.js | $(BUILD)
	node web/library.js $@

$(BUILD)/cadence.node: $(BUILD)/verified.h $(CORE) native/binding.c ../foundry/native/node.h Makefile | $(BUILD)
	$(CC) $(FLAGS) -I$(BUILD) -O3 -march=native -shared -fPIC native/schedule.c native/binding.c -o $@

.PHONY: test audit frozen verify draw measure check replay

test: native
	node tests/library.js
	node tests/oracle.js
	node tests/bulk.js
	node tests/solo.js
	node tests/rotate.js
	node tests/sparse.js

audit:
	ASAN_OPTIONS=detect_leaks=0 node tests/audit.js

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../foundry verify
	cd ../foundry && sha256sum --quiet -c PRIMARY.sha256 && sha256sum --quiet -c PAIRED.sha256 && sha256sum --quiet -c TRANSFER.sha256

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

draw: frozen native
	node lab/draw.js >$(BUILD)/blind.json

measure: frozen native
	$(PIN) node lab/race.js "$$(cat evidence/SEED)" >$(BUILD)/race.json
	$(PIN) node lab/scale.js "$$(cat evidence/SEED)" >$(BUILD)/scale.json

check: native
	node lab/draw.js check
	node lab/race.js check evidence/race.json "$$(cat evidence/SEED)"
	node lab/scale.js check evidence/scale.json "$$(cat evidence/SEED)"

replay: verify test audit check
