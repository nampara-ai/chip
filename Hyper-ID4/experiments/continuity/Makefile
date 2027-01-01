export OMP_NUM_THREADS = 1
BUILD = ../../build/continuity
PY = python3 -B
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../..
SOURCES = native/lift.c ../../layer4/jit_compiler.c
NATIVE = $(SOURCES) $(wildcard ../../layer4/*.h) ../../include/id4_state.h
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")

.PHONY: native tests references verify frozen live catalog separate-check replay dev race lab-check bench-check segments-check

native: $(BUILD)/lift

$(BUILD):
	mkdir -p $@

$(BUILD)/lift: $(NATIVE) | $(BUILD)
	gcc $(FLAGS) -O3 $(SOURCES) -ldl -o $@

$(BUILD)/audit: $(NATIVE) | $(BUILD)
	gcc $(FLAGS) -O1 -g -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer $(SOURCES) -ldl -o $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../prism verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

references: | $(BUILD)
	$(PY) oracle/generate.py >$(BUILD)/oracle.json
	cmp oracle/expected.json $(BUILD)/oracle.json

tests: native $(BUILD)/audit
	node tests/contracts.js
	node tests/algebra.js
	node -e 'for(const t of ["boundaries","scale"])console.log(require("../prism/tests/"+t).run(require("./web/continuity.js")))'
	sed 's@../web/@$(abspath web)/@g' ../prism/tests/machines.js >$(BUILD)/machines.js
	node $(BUILD)/machines.js
	$(PY) tests/lift.py $(BUILD)

separate-check:
	$(PY) separate/report.py check
	$(PY) separate/host.py check
	node separate/evaluate.js check

dev: tests
	$(MAKE) -C lab dev
	$(MAKE) -C bench dev
	$(MAKE) -C segments dev
	$(PY) separate/report.py check
	node separate/evaluate.js

live: native frozen
	node tests/catalog.js >$(BUILD)/catalog.json

catalog: live
	cmp tests/catalog.json $(BUILD)/catalog.json

lab-check bench-check segments-check: verify
	$(MAKE) -C $(@:%-check=%) check

replay: verify tests separate-check lab-check bench-check segments-check references catalog

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)

.PHONY: precision-check

precision-check: verify separate-check
	$(MAKE) -C precision check

replay: precision-check
