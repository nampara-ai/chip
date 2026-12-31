CC = gcc
PY = python3 -B
BUILD = ../../../build/dispatch/native
COMMON = -std=c17 -Wall -Wextra -Wpedantic -Werror
AUDIT = -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all
SRC = ../../fabric/fabric.c ../../fabric/native/engine.c ../../hierarchy/runtime.c
HDR = dispatch.h ../../fabric/engine.h ../../fabric/fabric.h ../../hierarchy/tree.h ../../hierarchy/runtime.h ../../events/events.c ../../events/events.h ../../../include/id4_state.h
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
export ASAN_OPTIONS = detect_leaks=0

.PHONY: check frozen test audit verify race

frozen:
	sha256sum --quiet -c FROZEN.sha256
	cd ../../fabric && sha256sum --quiet -c FROZEN.sha256
	cd ../../.. && sha256sum --quiet -c experiments/hierarchy/FROZEN.sha256

$(BUILD):
	mkdir -p $@

$(BUILD)/check $(BUILD)/check-audit: test.c dispatch.c $(HDR) $(SRC) | $(BUILD)
	$(CC) $(COMMON) $(if $(filter %-audit,$@),$(AUDIT),-O3) $< $(SRC) -o $@

$(BUILD)/race $(BUILD)/race-audit: race.c dispatch.c $(HDR) $(SRC) | $(BUILD)
	$(CC) $(COMMON) $(if $(filter %-audit,$@),$(AUDIT),-O3) $< dispatch.c $(SRC) -o $@

test: $(BUILD)/check $(BUILD)/race
audit: $(BUILD)/check-audit $(BUILD)/race-audit
test: EXT =
audit: EXT = -audit
test audit: frozen
	$(BUILD)/check$(EXT) "$$(cat SEED)" >$(BUILD)/$@.txt
	cmp checks.txt $(BUILD)/$@.txt
	cat $(BUILD)/$@.txt
	$(BUILD)/race$(EXT) --audit >$(BUILD)/$@.csv
	cmp audit.csv $(BUILD)/$@.csv

verify: frozen | $(BUILD)
	$(PY) analyze.py audit.csv timing.csv >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json

race: frozen $(BUILD)/race
	taskset -c $(CPU) $(BUILD)/race >$(BUILD)/fresh.csv
	$(PY) analyze.py audit.csv $(BUILD)/fresh.csv >$(BUILD)/fresh.json
	cat $(BUILD)/fresh.json

check: test audit verify
