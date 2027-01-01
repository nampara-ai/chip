export OMP_NUM_THREADS = 1
BUILD = ../../build/foundry
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN = taskset -c $(CPU)
WARN = -std=c17 -I../.. -Wall -Wextra -Wpedantic -Werror
FAST = $(WARN) -O3 -march=native
CORE = native/plan.c native/plan.h ../../include/id4_state.h

.PHONY: native

native: $(BUILD)/foundry.node

$(BUILD):
	mkdir -p $@

$(BUILD)/foundry.node: $(CORE) native/node.h native/binding.c Makefile | $(BUILD)
	$(CC) $(FAST) -fPIC -shared native/plan.c native/binding.c -o $@

.PHONY: audit

$(BUILD)/audit: $(CORE) tests/audit.c Makefile | $(BUILD)
	$(CC) $(WARN) -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all -Inative native/plan.c tests/audit.c -o $@

audit: $(BUILD)/audit
	ASAN_OPTIONS=detect_leaks=0 node tests/audit.js

$(BUILD)/race: $(CORE) lab/native.c ../../layer4/jit_compiler.c Makefile | $(BUILD)
	$(CC) $(FAST) -Inative lab/native.c native/plan.c ../../layer4/jit_compiler.c -ldl -o $@

.PHONY: dev test app browser baseline frozen verify check replay challenge draw measure control

test: native
	node tests/native.js
	node tests/phase.js
	node tests/discovery.js
	node tests/factory.js
	node app/check.js

app: | $(BUILD)
	node app/bundle.js $(BUILD)/Foundry-Factory.html

browser: app
	python3 -B app/smoke.py $(BUILD)/Foundry-Factory.html $(CHROME)

dev: test audit app

baseline:
	$(MAKE) -C ../chronicle replay
	cd ../chronicle && sha256sum --quiet -c stress/FROZEN.sha256 && node stress/long.js check

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../chronicle verify
	cd ../chronicle && sha256sum --quiet -c stress/FROZEN.sha256

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

control: | $(BUILD)
	mkdir -p $(BUILD)/control/evidence
	cp ../chronicle/evidence/SEED ../chronicle/evidence/PERIOD_SEED evidence/period.json $(BUILD)/control/evidence/
	cd $(BUILD)/control && node ../../../experiments/chronicle/stress/long.js check

check: native control
	node lab/draw.js check
	node lab/bench.js check
	node lab/factory.js --check evidence/factory.json

replay: verify dev check

draw: frozen native
	node lab/draw.js >$(BUILD)/blind.json

measure: frozen native $(BUILD)/race
	$(MAKE) -C ../continuity native
	cd ../chronicle && $(PIN) node stress/long.js "$$(cat evidence/PERIOD_SEED)" > $(BUILD)/period.json
	$(PIN) node lab/bench.js >$(BUILD)/race.json
	$(PIN) node lab/factory.js >$(BUILD)/factory.json

challenge: draw measure
